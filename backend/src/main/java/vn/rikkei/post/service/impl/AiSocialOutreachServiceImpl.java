package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import vn.rikkei.post.entity.AiSocialLead;
import vn.rikkei.post.exception.ResourceNotFoundException;
import vn.rikkei.post.repository.AiSocialLeadRepository;
import vn.rikkei.post.service.AiSocialOutreachService;
import vn.rikkei.post.service.LlmClientService;

import javax.xml.parsers.DocumentBuilderFactory;
import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiSocialOutreachServiceImpl implements AiSocialOutreachService {

    private static final String PLATFORM_FACEBOOK_CODE = "FACEBOOK";
    private static final String PLATFORM_FACEBOOK_LABEL = "Facebook";
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final List<String> DEFAULT_TOPICS = List.of(
            "tìm đơn vị giao hàng uy tín",
            "giao hàng nhanh chuyển phát",
            "ship nào uy tín shop online"
    );

    private final AiSocialLeadRepository leadRepository;
    private final LlmClientService llmClientService;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    @Override
    @Scheduled(cron = "0 0 */4 * * ?")
    @Transactional
    public List<AiSocialLead> scanAndEngageSocialLeads() {
        return scanAndEngageSocialLeads(null);
    }

    @Override
    @Transactional
    public List<AiSocialLead> scanAndEngageSocialLeads(String customTopic) {
        LocalDate today = LocalDate.now(VN_ZONE);
        String topic = (customTopic != null && !customTopic.isBlank())
                ? customTopic.trim()
                : DEFAULT_TOPICS.get(0);

        log.info("🔍 [AI Social Discovery - Facebook] Đang quét bài đăng thực tế trên Facebook ngày {} cho chủ đề '{}'...", today, topic);

        List<DiscoveredPost> candidates = new ArrayList<>();
        Set<String> seenUrls = new HashSet<>();

        collectSerperFacebookCandidates(topic, candidates, seenUrls);
        collectGeminiFacebookCandidates(topic, today, candidates, seenUrls);
        collectRssFacebookCandidates(customTopic, topic, today, candidates, seenUrls);

        List<AiSocialLead> savedLeads = candidates.stream()
                .filter(this::isEligibleFacebookCandidate)
                .limit(12)
                .map(post -> leadRepository.save(buildLeadEntity(post)))
                .toList();

        log.info("✅ [AI Social Discovery - Facebook] Hoàn tất quét ngày {}: tìm thấy {} ứng viên Facebook, lưu mới {} bài đăng.",
                today, candidates.size(), savedLeads.size());
        return savedLeads;
    }

    private AiSocialLead buildLeadEntity(DiscoveredPost post) {
        Optional<String> aiReply = tryGenerateAiComment(post);
        String authorName = (post.sourceContext != null && !post.sourceContext.isBlank())
                ? post.sourceContext
                : PLATFORM_FACEBOOK_LABEL;
        String inquiry = (post.snippet != null && !post.snippet.isBlank()) ? post.snippet : post.postTitle;
        return AiSocialLead.builder()
                .platform(PLATFORM_FACEBOOK_CODE)
                .authorName(authorName)
                .postTitle(truncate(post.postTitle, 480))
                .postUrl(truncate(post.postUrl, 990))
                .sourceContext(truncate(post.sourceContext, 240))
                .inquiryContent(inquiry)
                .aiComment(aiReply.orElse(null))
                .status(aiReply.isPresent() ? "AI_DRAFTED" : "DISCOVERED")
                .potentialScore(computeRelevanceScore(post.postTitle + " " + post.snippet))
                .publishedAt(post.publishedAt != null ? post.publishedAt : LocalDateTime.now(VN_ZONE))
                .build();
    }

    private boolean isEligibleFacebookCandidate(DiscoveredPost post) {
        return post.postUrl != null && !post.postUrl.isBlank()
                && PLATFORM_FACEBOOK_CODE.equalsIgnoreCase(post.platform)
                && isRelevantDeliveryPost(post.postTitle, post.snippet)
                && !leadRepository.existsByPostUrl(post.postUrl);
    }

    private void collectSerperFacebookCandidates(String topic, List<DiscoveredPost> candidates, Set<String> seenUrls) {
        List<String> serperQueries = List.of(
                "site:facebook.com (\"" + topic + "\" OR \"tìm đơn vị giao hàng uy tín\" OR \"giao hàng nào uy tín\")",
                "site:facebook.com (\"đơn vị vận chuyển\" OR \"chuyển phát nhanh\" OR \"shipper\")"
        );
        for (String sq : serperQueries) {
            for (LlmClientService.WebSearchHit hit : llmClientService.searchWithSerper(sq, 10)) {
                if (isFacebookPost(hit.source(), hit.link(), hit.title())) {
                    collectCandidate(candidates, seenUrls, new DiscoveredPost(
                            "FACEBOOK",
                            hit.source() != null && !hit.source().isBlank() ? hit.source() : "Facebook",
                            hit.title(),
                            hit.link(),
                            hit.snippet(),
                            LocalDateTime.now(VN_ZONE)
                    ));
                }
            }
        }
    }

    private void collectGeminiFacebookCandidates(String topic, LocalDate today, List<DiscoveredPost> candidates, Set<String> seenUrls) {
        String geminiPrompt = String.format(
                "Tìm các bài viết công khai trên Facebook (site:facebook.com) đăng trong ngày hôm nay (%s) tại Việt Nam về chủ đề '%s' (tìm đơn vị giao hàng uy tín, chuyển phát nhanh, vận chuyển cho shop). Chỉ lấy nguồn Facebook.",
                today.format(DateTimeFormatter.ofPattern("dd/MM/yyyy")),
                topic
        );
        LlmClientService.GroundedSearchResult grounded = llmClientService.searchWebWithGemini(geminiPrompt);
        for (LlmClientService.WebSearchHit hit : grounded.groundedHits()) {
            if (isFacebookPost(hit.source(), hit.link(), hit.title())) {
                collectCandidate(candidates, seenUrls, new DiscoveredPost(
                        "FACEBOOK",
                        "Facebook (Google Grounding)",
                        hit.title(),
                        hit.link(),
                        hit.title(),
                        LocalDateTime.now(VN_ZONE)
                ));
            }
        }
    }

    private void collectRssFacebookCandidates(String customTopic, String topic, LocalDate today, List<DiscoveredPost> candidates, Set<String> seenUrls) {
        List<String> rssQueries = (customTopic != null && !customTopic.isBlank())
                ? List.of(
                        "site:facebook.com \"" + topic + "\" when:1d",
                        "site:facebook.com (\"tìm đơn vị giao hàng\" OR \"giao hàng uy tín\" OR \"ship hàng\" OR \"đơn vị vận chuyển\") when:1d",
                        "site:facebook.com (\"giao hàng\" OR \"vận chuyển\" OR \"chuyển phát\") when:1d"
                )
                : List.of(
                        "site:facebook.com (\"tìm đơn vị giao hàng\" OR \"giao hàng uy tín\" OR \"ship hàng\" OR \"đơn vị vận chuyển\") when:1d",
                        "site:facebook.com (\"giao hàng\" OR \"vận chuyển\" OR \"chuyển phát\") when:1d"
                );
        for (String rq : rssQueries) {
            for (DiscoveredPost rssPost : fetchLiveRssPostsToday(rq, today)) {
                collectCandidate(candidates, seenUrls, rssPost);
            }
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<AiSocialLead> getAllLeads() {
        return leadRepository.findByPlatformOrderByCreatedAtDesc("FACEBOOK");
    }

    @Override
    @Transactional
    public AiSocialLead markAsReplied(Long leadId) {
        AiSocialLead lead = leadRepository.findById(leadId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bài đăng ID: " + leadId));
        lead.setStatus("REPLIED");
        return leadRepository.save(lead);
    }

    @Override
    @Transactional
    public void deleteLead(Long leadId) {
        AiSocialLead lead = leadRepository.findById(leadId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bài đăng ID: " + leadId));
        leadRepository.delete(lead);
    }

    @Override
    @Transactional
    @EventListener(ApplicationReadyEvent.class)
    public void cleanupSimulatedLeads() {
        try {
            leadRepository.deleteByPostUrlIsNull();
            leadRepository.deleteByPlatformNot("FACEBOOK");
        } catch (Exception e) {
            log.warn("Không thể dọn dẹp dữ liệu mô phỏng / ngoài Facebook cũ: {}", e.getMessage());
        }
    }

    private void collectCandidate(List<DiscoveredPost> list, Set<String> seenUrls, DiscoveredPost post) {
        if (post.postUrl == null || post.postUrl.isBlank()) return;
        if (!post.postUrl.startsWith("http://") && !post.postUrl.startsWith("https://")) return;
        if (seenUrls.add(post.postUrl)) {
            list.add(post);
        }
    }

    public List<DiscoveredPost> fetchLiveRssPostsToday(String query, LocalDate today) {
        List<DiscoveredPost> results = new ArrayList<>();
        try {
            String url = "https://news.google.com/rss/search?q="
                    + URLEncoder.encode(query, StandardCharsets.UTF_8)
                    + "&hl=vi&gl=VN&ceid=VN:vi";
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(12))
                    .header("User-Agent", "Mozilla/5.0 (compatible; RikkeiPostMonitor/1.0)")
                    .GET()
                    .build();

            HttpResponse<byte[]> response = httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("RSS search HTTP {} cho truy vấn '{}'", response.statusCode(), query);
                return results;
            }

            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setFeature(javax.xml.XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
            factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
            factory.setAttribute(javax.xml.XMLConstants.ACCESS_EXTERNAL_DTD, "");
            factory.setAttribute(javax.xml.XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
            Document doc = factory.newDocumentBuilder().parse(new ByteArrayInputStream(response.body()));
            NodeList items = doc.getElementsByTagName("item");

            for (int i = 0; i < items.getLength(); i++) {
                Element el = (Element) items.item(i);
                String title = getTagText(el, "title");
                String link = getTagText(el, "link");
                String pubDateStr = getTagText(el, "pubDate");
                String description = stripHtml(getTagText(el, "description"));
                String source = getTagText(el, "source");

                LocalDateTime publishedAt = parseRfc1123ToVn(pubDateStr);
                if (publishedAt != null && publishedAt.toLocalDate().equals(today)
                        && isFacebookPost(source, link, title)) {
                    results.add(new DiscoveredPost(
                            "FACEBOOK",
                            source.isBlank() ? "Facebook" : source,
                            title,
                            link,
                            description.isBlank() ? title : description,
                            publishedAt
                    ));
                }
            }
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            log.warn("Tiến trình quét RSS '{}' bị gián đoạn", query);
        } catch (Exception e) {
            log.warn("Lỗi quét RSS thực tế cho '{}': {}", query, e.getMessage());
        }
        return results;
    }

    private Optional<String> tryGenerateAiComment(DiscoveredPost post) {
        String systemPrompt = String.format("""
                Bạn là chuyên viên tư vấn dịch vụ của Rikkei Post trên %s.
                Hãy viết 1 bình luận phản hồi ngắn gọn, tự nhiên, lịch sự bằng tiếng Việt để giới thiệu giải pháp vận chuyển Rikkei Post (lấy hàng tận nơi miễn phí, bồi thường 100%% hàng khai giá, miễn phí thu hộ COD dưới 3 triệu, hotline 1900 6868).
                Chỉ trả về nội dung bình luận, tối đa 3-4 câu.
                """, post.platform);
        String userPrompt = "Tiêu đề bài đăng: " + post.postTitle + "\nNội dung: " + post.snippet;
        return llmClientService.generateLiveCompletion(systemPrompt, userPrompt);
    }

    static boolean isFacebookPost(String source, String url, String title) {
        String s = source != null ? source.toLowerCase(Locale.ROOT) : "";
        String u = url != null ? url.toLowerCase(Locale.ROOT) : "";
        String t = title != null ? title.toLowerCase(Locale.ROOT) : "";
        return u.contains("facebook.com")
                || u.contains("fb.com")
                || s.contains("facebook")
                || t.endsWith("- facebook");
    }

    static String detectPlatform(String url) {
        if (url == null) return "WEB";
        String lower = url.toLowerCase(Locale.ROOT);
        if (lower.contains("facebook.com") || lower.contains("fb.com")) return "FACEBOOK";
        if (lower.contains("tiktok.com")) return "TIKTOK";
        if (lower.contains("threads.net")) return "THREADS";
        if (lower.contains("instagram.com")) return "INSTAGRAM";
        if (lower.contains("news.google.com") || lower.contains("google.")) return "GOOGLE";
        return "WEB";
    }

    private LocalDateTime parseRfc1123ToVn(String pubDateStr) {
        if (pubDateStr == null || pubDateStr.isBlank()) return null;
        try {
            return ZonedDateTime.parse(pubDateStr.trim(), DateTimeFormatter.RFC_1123_DATE_TIME)
                    .withZoneSameInstant(VN_ZONE)
                    .toLocalDateTime();
        } catch (Exception e) {
            return null;
        }
    }

    static boolean isRelevantDeliveryPost(String title, String snippet) {
        String combined = ((title != null ? title : "") + " " + (snippet != null ? snippet : "")).toLowerCase(Locale.ROOT);
        for (String kw : List.of("giao hàng", "chuyển phát", "vận chuyển", "bưu chính", "bưu cục", "ship hàng", "shipper", "logistics", "giao nhận", "thu hộ cod")) {
            if (combined.contains(kw)) {
                return true;
            }
        }
        return false;
    }

    private int computeRelevanceScore(String text) {
        if (text == null) return 75;
        String lower = text.toLowerCase(Locale.ROOT);
        int score = 70;
        for (String kw : List.of("giao hàng", "chuyển phát", "vận chuyển", "ship", "uy tín", "bưu cục", "cod", "logistics")) {
            if (lower.contains(kw)) score += 5;
        }
        return Math.min(99, score);
    }

    private String getTagText(Element parent, String tag) {
        NodeList nodes = parent.getElementsByTagName(tag);
        if (nodes.getLength() == 0 || nodes.item(0) == null) return "";
        String content = nodes.item(0).getTextContent();
        return content != null ? content.trim() : "";
    }

    private String stripHtml(String html) {
        if (html == null || html.isBlank()) return "";
        return html.replaceAll("<[^>]+>", " ").replace("&nbsp;", " ").replaceAll("\\s+", " ").trim();
    }

    private String truncate(String val, int max) {
        if (val == null) return null;
        return val.length() <= max ? val : val.substring(0, max);
    }

    public record DiscoveredPost(
            String platform,
            String sourceContext,
            String postTitle,
            String postUrl,
            String snippet,
            LocalDateTime publishedAt
    ) {}
}
