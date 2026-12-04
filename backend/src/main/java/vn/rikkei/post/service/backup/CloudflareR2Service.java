package vn.rikkei.post.service.backup;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import vn.rikkei.post.exception.ServiceOperationException;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Dịch vụ lưu trữ đối tượng tương thích S3 trên Cloudflare R2 (AWS Signature V4).
 */
@Slf4j
@Service
public class CloudflareR2Service {

    private static final DateTimeFormatter AMZ_DATE_FMT =
            DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);
    private static final DateTimeFormatter DATE_STAMP_FMT =
            DateTimeFormatter.ofPattern("yyyyMMdd").withZone(ZoneOffset.UTC);
    private static final String EMPTY_SHA256 =
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
    private static final String HTTPS_SCHEME = "https://";

    @Value("${cloudflare.r2.account-id:}")
    private String accountId;

    @Value("${cloudflare.r2.access-key-id:}")
    private String accessKeyId;

    @Value("${cloudflare.r2.secret-access-key:}")
    private String secretAccessKey;

    @Value("${cloudflare.r2.bucket-name:rikkei-post}")
    private String bucketName;

    @Value("${cloudflare.r2.public-url-prefix:}")
    private String publicUrlPrefix;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .build();

    public boolean isConfigured() {
        return accountId != null && !accountId.isBlank()
                && !accountId.contains("your_cloudflare")
                && accessKeyId != null && !accessKeyId.isBlank()
                && !accessKeyId.contains("your_r2")
                && secretAccessKey != null && !secretAccessKey.isBlank()
                && !secretAccessKey.contains("your_r2")
                && bucketName != null && !bucketName.isBlank();
    }

    public String getBucketName() {
        return bucketName;
    }

    public R2ConnectionStatus checkConnection() {
        if (!isConfigured()) {
            return new R2ConnectionStatus(false, false, bucketName, "", "Chưa cấu hình đầy đủ thông số Cloudflare R2");
        }
        String host = resolveHost();
        try {
            HttpResponse<byte[]> resp = sendSignedRequest("GET", "", "list-type=2&max-keys=1",
                    HttpRequest.BodyPublishers.noBody(), EMPTY_SHA256, null);
            boolean ok = resp.statusCode() >= 200 && resp.statusCode() < 300;
            String msg = ok
                    ? "Kết nối thành công tới bucket '" + bucketName + "'"
                    : "Cloudflare R2 trả về HTTP " + resp.statusCode();
            return new R2ConnectionStatus(true, ok, bucketName, HTTPS_SCHEME + host, msg);
        } catch (Exception e) {
            return new R2ConnectionStatus(true, false, bucketName, HTTPS_SCHEME + host, e.getMessage());
        }
    }

    public R2UploadResult uploadFile(String objectKey, File file, String contentType) {
        ensureConfigured();
        if (file == null || !file.exists()) {
            throw new IllegalArgumentException("Không tìm thấy tệp cục bộ để đẩy lên Cloudflare R2.");
        }
        String sha256Hex = computeSha256Hex(file);
        String ct = (contentType != null && !contentType.isBlank()) ? contentType : "application/gzip";
        HttpRequest.BodyPublisher bodyPublisher;
        try {
            bodyPublisher = HttpRequest.BodyPublishers.ofFile(file.toPath());
        } catch (IOException e) {
            throw new ServiceOperationException("Không thể đọc file để tải lên Cloudflare R2", e);
        }
        HttpResponse<byte[]> resp = sendSignedRequest(
                "PUT",
                objectKey,
                "",
                bodyPublisher,
                sha256Hex,
                ct
        );
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            String errBody = new String(resp.body(), StandardCharsets.UTF_8);
            throw new ServiceOperationException("Upload lên Cloudflare R2 thất bại (HTTP " + resp.statusCode() + "): " + errBody);
        }

        String url = buildObjectUrl(objectKey);
        log.info("☁️ Đã sao lưu file lên Cloudflare R2: bucket={}, key={}, size={} bytes",
                bucketName, objectKey, file.length());
        return new R2UploadResult(objectKey, url, file.length(), sha256Hex);
    }

    public List<R2ObjectInfo> listObjects(String prefix) {
        if (!isConfigured()) {
            return List.of();
        }
        try {
            String cleanPrefix = prefix != null ? prefix : "";
            String qs = cleanPrefix.isBlank()
                    ? "list-type=2"
                    : "list-type=2&prefix=" + urlEncode(cleanPrefix);
            HttpResponse<byte[]> resp = sendSignedRequest("GET", "", qs,
                    HttpRequest.BodyPublishers.noBody(), EMPTY_SHA256, null);
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                log.warn("Không thể liệt kê object trên R2: HTTP {}", resp.statusCode());
                return List.of();
            }

            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setFeature(javax.xml.XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
            factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
            factory.setAttribute(javax.xml.XMLConstants.ACCESS_EXTERNAL_DTD, "");
            factory.setAttribute(javax.xml.XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
            Document doc = factory.newDocumentBuilder().parse(new ByteArrayInputStream(resp.body()));
            NodeList contents = doc.getElementsByTagName("Contents");

            List<R2ObjectInfo> list = new ArrayList<>();
            for (int i = 0; i < contents.getLength(); i++) {
                Element el = (Element) contents.item(i);
                String key = getTag(el, "Key");
                long size = Long.parseLong(getTag(el, "Size").isBlank() ? "0" : getTag(el, "Size"));
                String lastModified = getTag(el, "LastModified");
                String etag = getTag(el, "ETag").replace("\"", "");
                String fileName = key.contains("/") ? key.substring(key.lastIndexOf('/') + 1) : key;
                list.add(new R2ObjectInfo(key, fileName, size, formatBytes(size), lastModified, etag, buildObjectUrl(key)));
            }
            list.sort(Comparator.comparing(R2ObjectInfo::lastModified).reversed());
            return list;
        } catch (Exception e) {
            log.warn("Lỗi liệt kê dữ liệu Cloudflare R2: {}", e.getMessage());
            return List.of();
        }
    }

    public byte[] downloadObject(String objectKey) {
        ensureConfigured();
        HttpResponse<byte[]> resp = sendSignedRequest("GET", objectKey, "",
                HttpRequest.BodyPublishers.noBody(), EMPTY_SHA256, null);
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new ServiceOperationException("Tải tệp từ Cloudflare R2 thất bại (HTTP " + resp.statusCode() + ")");
        }
        return resp.body();
    }

    public void deleteObject(String objectKey) {
        ensureConfigured();
        HttpResponse<byte[]> resp = sendSignedRequest("DELETE", objectKey, "",
                HttpRequest.BodyPublishers.noBody(), EMPTY_SHA256, null);
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new ServiceOperationException("Xóa tệp trên Cloudflare R2 thất bại (HTTP " + resp.statusCode() + ")");
        }
        log.info("🗑️ Đã xóa bản backup trên Cloudflare R2: {}", objectKey);
    }

    private HttpResponse<byte[]> sendSignedRequest(
            String method,
            String objectKey,
            String canonicalQueryString,
            HttpRequest.BodyPublisher bodyPublisher,
            String payloadSha256,
            String contentType
    ) {
        String host = resolveHost();
        String encodedPath = encodeObjectPath(objectKey);
        String canonicalUri = "/" + bucketName.trim() + (encodedPath.isEmpty() ? "" : "/" + encodedPath);

        Instant now = Instant.now();
        String amzDate = AMZ_DATE_FMT.format(now);
        String dateStamp = DATE_STAMP_FMT.format(now);

        StringBuilder canonicalHeaders = new StringBuilder();
        StringBuilder signedHeaders = new StringBuilder();

        if (contentType != null && !contentType.isBlank()) {
            canonicalHeaders.append("content-type:").append(contentType).append("\n");
            signedHeaders.append("content-type;");
        }
        canonicalHeaders.append("host:").append(host).append("\n");
        canonicalHeaders.append("x-amz-content-sha256:").append(payloadSha256).append("\n");
        canonicalHeaders.append("x-amz-date:").append(amzDate).append("\n");
        signedHeaders.append("host;x-amz-content-sha256;x-amz-date");

        String canonicalRequest = method + "\n"
                + canonicalUri + "\n"
                + (canonicalQueryString != null ? canonicalQueryString : "") + "\n"
                + canonicalHeaders + "\n"
                + signedHeaders + "\n"
                + payloadSha256;

        String scope = dateStamp + "/auto/s3/aws4_request";
        String stringToSign = "AWS4-HMAC-SHA256\n"
                + amzDate + "\n"
                + scope + "\n"
                + sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8));

        byte[] signingKey = getSignatureKey(secretAccessKey.trim(), dateStamp, "auto", "s3");
        String signature = toHex(hmacSha256(signingKey, stringToSign));
        String authorization = "AWS4-HMAC-SHA256 Credential=" + accessKeyId.trim() + "/" + scope
                + ", SignedHeaders=" + signedHeaders
                + ", Signature=" + signature;

        String fullUrl = HTTPS_SCHEME + host + canonicalUri
                + (canonicalQueryString != null && !canonicalQueryString.isBlank() ? "?" + canonicalQueryString : "");

        HttpRequest.Builder reqBuilder = HttpRequest.newBuilder()
                .uri(URI.create(fullUrl))
                .timeout(Duration.ofMinutes(3))
                .header("x-amz-date", amzDate)
                .header("x-amz-content-sha256", payloadSha256)
                .header("Authorization", authorization);

        if (contentType != null && !contentType.isBlank()) {
            reqBuilder.header("Content-Type", contentType);
        }

        HttpRequest request = switch (method) {
            case "PUT" -> reqBuilder.PUT(bodyPublisher).build();
            case "DELETE" -> reqBuilder.DELETE().build();
            default -> reqBuilder.GET().build();
        };

        try {
            return httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ServiceOperationException("Yêu cầu Cloudflare R2 bị gián đoạn", e);
        } catch (IOException e) {
            throw new ServiceOperationException("Lỗi kết nối tới Cloudflare R2", e);
        }
    }

    private void ensureConfigured() {
        if (!isConfigured()) {
            throw new IllegalStateException("Chưa cấu hình đầy đủ Cloudflare R2 trong application.yml");
        }
    }

    private String resolveHost() {
        return accountId.trim() + ".r2.cloudflarestorage.com";
    }

    private String buildObjectUrl(String objectKey) {
        String prefix = (publicUrlPrefix != null && !publicUrlPrefix.isBlank())
                ? publicUrlPrefix.replaceAll("/+$", "")
                : HTTPS_SCHEME + resolveHost();
        if (prefix.endsWith("/" + bucketName.trim())) {
            return prefix + "/" + objectKey;
        }
        return prefix + "/" + bucketName.trim() + "/" + objectKey;
    }

    private String encodeObjectPath(String key) {
        if (key == null || key.isBlank()) return "";
        String[] parts = key.replaceAll("^/+", "").split("/");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            if (i > 0) sb.append("/");
            sb.append(urlEncode(parts[i]));
        }
        return sb.toString();
    }

    private String urlEncode(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20").replace("*", "%2A").replace("%7E", "~");
    }

    private byte[] getSignatureKey(String secret, String dateStamp, String region, String service) {
        byte[] kSecret = ("AWS4" + secret).getBytes(StandardCharsets.UTF_8);
        byte[] kDate = hmacSha256(kSecret, dateStamp);
        byte[] kRegion = hmacSha256(kDate, region);
        byte[] kService = hmacSha256(kRegion, service);
        return hmacSha256(kService, "aws4_request");
    }

    private byte[] hmacSha256(byte[] key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new ServiceOperationException("Lỗi ký HMAC-SHA256 cho Cloudflare R2", e);
        }
    }

    private String computeSha256Hex(File file) {
        try (InputStream is = Files.newInputStream(file.toPath())) {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) != -1) {
                md.update(buf, 0, n);
            }
            return toHex(md.digest());
        } catch (IOException | GeneralSecurityException e) {
            throw new ServiceOperationException("Không thể tính SHA-256 cho file sao lưu", e);
        }
    }

    private String sha256Hex(byte[] data) {
        try {
            return toHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (GeneralSecurityException e) {
            throw new ServiceOperationException("Không thể tính SHA-256 cho yêu cầu R2", e);
        }
    }

    private String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    private String getTag(Element parent, String tag) {
        NodeList nodes = parent.getElementsByTagName(tag);
        if (nodes.getLength() == 0 || nodes.item(0) == null) return "";
        String txt = nodes.item(0).getTextContent();
        return txt != null ? txt.trim() : "";
    }

    private String formatBytes(long bytes) {
        if (bytes <= 0) return "0 B";
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024 * 1024) return String.format("%.2f KB", bytes / 1024.0);
        if (bytes < 1024L * 1024 * 1024) return String.format("%.2f MB", bytes / (1024.0 * 1024.0));
        return String.format("%.2f GB", bytes / (1024.0 * 1024.0 * 1024.0));
    }

    public record R2UploadResult(String objectKey, String url, long sizeBytes, String sha256) {}

    public record R2ObjectInfo(String objectKey, String fileName, long sizeBytes, String sizeFormatted,
                               String lastModified, String etag, String url) {}

    public record R2ConnectionStatus(boolean configured, boolean connected, String bucketName,
                                     String endpoint, String message) {}
}
