package vn.rikkei.post.service.impl;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.attendance.*;
import vn.rikkei.post.entity.AttendanceRecord;
import vn.rikkei.post.entity.EmployeeFaceProfile;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.entity.Warehouse;
import vn.rikkei.post.repository.AttendanceRecordRepository;
import vn.rikkei.post.repository.EmployeeFaceProfileRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.repository.WarehouseRepository;
import vn.rikkei.post.security.CustomUserDetails;
import vn.rikkei.post.service.AttendanceService;
import vn.rikkei.post.service.CloudinaryUploadService;
import vn.rikkei.post.service.RedisService;
import vn.rikkei.post.util.DriverCancelLimitUtils;

import javax.imageio.ImageIO;
import java.awt.Graphics2D;
import java.awt.Image;
import java.awt.geom.AffineTransform;
import java.awt.image.AffineTransformOp;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

@Service
@RequiredArgsConstructor
@Slf4j
public class AttendanceServiceImpl implements AttendanceService {

    private final AttendanceRecordRepository attendanceRepository;
    private final EmployeeFaceProfileRepository faceProfileRepository;
    private final UserRepository userRepository;
    private final WarehouseRepository warehouseRepository;

    @Autowired(required = false)
    private CloudinaryUploadService cloudinaryUploadService;

    @Autowired(required = false)
    private RedisService redisService;

    @Value("${app.attendance.require-liveness:true}")
    private boolean requireLiveness = true;

    private final Map<String, StoredLivenessChallenge> localChallengeStore = new ConcurrentHashMap<>();

    private static final double MAX_ALLOWED_DISTANCE_KM = 0.8; // Bán kính tối đa 800m quanh kho bưu cục
    private static final double MIN_FACE_SIMILARITY_THRESHOLD = 62.0; // Ngưỡng nhận diện khớp khuôn mặt >= 62% (đã chuẩn hóa thiếu sáng)
    private static final long LIVENESS_TTL_SECONDS = 180L;
    private static final String REDIS_LIVENESS_PREFIX = "rkp:ekyc:challenge:";
    private static final double MIN_FRAME_MOTION_DIFF = 1.4; // Chống ảnh tĩnh / giữ nguyên 1 bức ảnh
    private static final double MAX_SCENE_SWAP_DIFF = 62.0; // Chống tráo đổi khung cảnh khác hoàn toàn
    private static final double MIN_INTRA_SESSION_SIMILARITY = 38.0;
    private static final String ERR_EMPLOYEE_NOT_FOUND = "Không tìm thấy thông tin nhân viên!";
    private static final String ROLE_ADMIN = "ROLE_ADMIN";
    private static final String ROLE_BRANCH_MANAGER = "ROLE_BRANCH_MANAGER";
    private static final String ROLE_POST_OFFICE_MANAGER = "ROLE_POST_OFFICE_MANAGER";

    @Override
    public LivenessChallengeResponse issueLivenessChallenge(Long userId) {
        if (userId == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Chưa xác thực người dùng để tạo phiên eKYC!");
        }

        // Cleanup expired local entries opportunistically
        Instant now = Instant.now();
        localChallengeStore.entrySet().removeIf(e -> e.getValue().expiresAtEpochSec() < now.getEpochSecond());

        List<String> actionPool = new ArrayList<>(Arrays.asList("TURN_LEFT", "TURN_RIGHT", "SMILE_NOD", "LOOK_CLOSE"));
        Collections.shuffle(actionPool);
        String action1 = actionPool.get(0);

        List<LivenessChallengeResponse.LivenessStepDto> steps = List.of(
                LivenessChallengeResponse.LivenessStepDto.builder()
                        .stepIndex(1)
                        .code("STRAIGHT")
                        .instruction("Nhìn thẳng vào chính giữa khung oval")
                        .durationMs(950)
                        .build(),
                buildStepDto(2, action1)
        );

        String challengeId = UUID.randomUUID().toString();
        long expiresAt = now.getEpochSecond() + LIVENESS_TTL_SECONDS;
        StoredLivenessChallenge stored = new StoredLivenessChallenge(
                challengeId, userId, List.of("STRAIGHT", action1), expiresAt
        );
        localChallengeStore.put(challengeId, stored);

        if (redisService != null) {
            redisService.set(
                    REDIS_LIVENESS_PREFIX + challengeId,
                    userId + "|" + String.join(",", stored.actionCodes()) + "|" + expiresAt,
                    LIVENESS_TTL_SECONDS,
                    TimeUnit.SECONDS
            );
        }

        return LivenessChallengeResponse.builder()
                .challengeId(challengeId)
                .expiresInSeconds(LIVENESS_TTL_SECONDS)
                .steps(steps)
                .build();
    }

    private LivenessChallengeResponse.LivenessStepDto buildStepDto(int stepIndex, String code) {
        return switch (code) {
            case "TURN_LEFT" -> LivenessChallengeResponse.LivenessStepDto.builder()
                    .stepIndex(stepIndex)
                    .code("TURN_LEFT")
                    .instruction("Quay nhẹ mặt sang TRÁI")
                    .durationMs(1300)
                    .build();
            case "TURN_RIGHT" -> LivenessChallengeResponse.LivenessStepDto.builder()
                    .stepIndex(stepIndex)
                    .code("TURN_RIGHT")
                    .instruction("Quay nhẹ mặt sang PHẢI")
                    .durationMs(1300)
                    .build();
            case "LOOK_CLOSE" -> LivenessChallengeResponse.LivenessStepDto.builder()
                    .stepIndex(stepIndex)
                    .code("LOOK_CLOSE")
                    .instruction("Đưa khuôn mặt lại GẦN camera hơn một chút")
                    .durationMs(1250)
                    .build();
            default -> LivenessChallengeResponse.LivenessStepDto.builder()
                    .stepIndex(stepIndex)
                    .code("SMILE_NOD")
                    .instruction("Mỉm cười tươi hoặc gật đầu nhẹ")
                    .durationMs(1250)
                    .build();
        };
    }

    @Override
    @Transactional
    public AttendanceResponse checkIn(CheckInRequest request, Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_EMPLOYEE_NOT_FOUND));

        LocalDate today = LocalDate.now();
        Optional<AttendanceRecord> existingOpt = attendanceRepository.findByUserIdAndWorkDate(userId, today);
        if (existingOpt.isPresent() && existingOpt.get().getCheckInTime() != null) {
            throw new IllegalStateException(
                    "Bạn đã thực hiện Check-in ngày hôm nay lúc: " + existingOpt.get().getCheckInTime().toLocalTime());
        }

        // 1. Kiểm tra tọa độ GPS từ thiết bị
        if (request.getLat() == null || request.getLng() == null
                || (Math.abs(request.getLat()) < 0.0001 && Math.abs(request.getLng()) < 0.0001)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Không thể xác định tọa độ GPS của bạn! Vui lòng bật định vị trên thiết bị và bấm 'Cập nhật GPS'.");
        }

        // 2. Xác định kho bưu cục và kiểm tra bán kính địa lý (Geofencing)
        Warehouse wh = resolveUserWarehouse(user);
        if (wh == null || wh.getLatitude() == null || wh.getLongitude() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Tài khoản của bạn chưa được phân công bưu cục công tác hoặc kho chưa có tọa độ GPS! Vui lòng liên hệ quản lý để gán bưu cục trước khi chấm công.");
        }

        double distanceKm = calculateDistanceKm(request.getLat(), request.getLng(), wh.getLatitude(),
                wh.getLongitude());
        if (distanceKm > MAX_ALLOWED_DISTANCE_KM) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    String.format(
                            "Vị trí không hợp lệ! Bạn đang cách kho '%s' %.2f km (vượt quá bán kính cho phép %.2f km / %d mét). Chấm công bị từ chối! Vui lòng có mặt tại kho bưu cục để thực hiện.",
                            wh.getName(), distanceKm, MAX_ALLOWED_DISTANCE_KM, (int) (MAX_ALLOWED_DISTANCE_KM * 1000)));
        }

        // 3. Nhận diện và đối chiếu khuôn mặt + eKYC Liveness (chống ảnh cũ / chụp lại màn hình)
        FaceVerificationResult faceResult = verifyBankingLivenessAndFace(
                userId,
                request.getPhotoBase64(),
                request.getLivenessChallengeId(),
                request.getLivenessFrames()
        );
        String storedPhoto = resolveStoredFramePhoto(request.getPhotoBase64(), request.getLivenessFrames());
        if (!faceResult.isMatched()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    String.format(
                            "Xác thực khuôn mặt thất bại! Khuôn mặt không khớp với hồ sơ FaceID đã đăng ký (Độ khớp đạt %.1f%%, yêu cầu >= %.1f%%). Vui lòng không chấm công hộ người khác!",
                            faceResult.similarityScore(), MIN_FACE_SIMILARITY_THRESHOLD));
        }

        // 4. Lưu bản ghi chấm công hợp lệ
        LocalDateTime now = LocalDateTime.now();
        String status = now.toLocalTime().isAfter(LocalTime.of(8, 30)) ? "LATE" : "CHECKED_IN";

        String primaryRole = user.getRoles().stream()
                .map(Role::getRoleName)
                .filter(r -> !r.equals("ROLE_MERCHANT"))
                .findFirst().orElse("ROLE_SHIPPER");

        AttendanceRecord attRecord = existingOpt.orElseGet(() -> AttendanceRecord.builder()
                .userId(userId)
                .employeeName(user.getFullName())
                .roleName(primaryRole)
                .warehouseId(wh.getId())
                .warehouseName(wh.getName())
                .workDate(today)
                .build());

        attRecord.setCheckInTime(now);
        attRecord.setCheckInPhotoUrl(storedPhoto);
        attRecord.setCheckInLat(request.getLat());
        attRecord.setCheckInLng(request.getLng());
        attRecord.setDistanceFromWarehouseKm(Math.round(distanceKm * 100.0) / 100.0);
        attRecord.setIsLocationValid(true);
        attRecord.setIsFaceMatched(true);
        attRecord.setFaceMatchConfidence(faceResult.similarityScore());
        attRecord.setStatus(status);
        attRecord.setNotes(request.getNotes() != null ? request.getNotes().trim() : null);

        AttendanceRecord saved = attendanceRepository.save(attRecord);
        log.info("Nhân viên {} check-in thành công: kho={}, status={}, distance={}km, faceMatch={}%",
                user.getFullName(), wh.getName(), status, attRecord.getDistanceFromWarehouseKm(),
                faceResult.similarityScore());
        return mapToResponse(saved);
    }

    @Override
    @Transactional
    public AttendanceResponse instantDriverCheckIn(CheckInRequest request, Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_EMPLOYEE_NOT_FOUND));

        boolean isInstantDriver = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> "ROLE_INSTANT_DRIVER".equalsIgnoreCase(r.getRoleName()));
        if (!isInstantDriver) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Chỉ tài xế Hỏa tốc (ROLE_INSTANT_DRIVER) mới sử dụng luồng check-in này!");
        }

        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();
        if (DriverCancelLimitUtils.syncDailyWindowIfExpired(user, today, now)) {
            userRepository.save(user);
        }
        if (DriverCancelLimitUtils.isDriverLocked(user, now)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Tài khoản của bạn đã bị tạm khóa nhận đơn đến hết hôm nay (mở lại lúc 00:00 ngày "
                            + user.getDriverCancelLockedUntil().toLocalDate()
                            + ") do hủy quá 5 đơn trong ngày.");
        }
        Optional<AttendanceRecord> existingOpt = attendanceRepository.findByUserIdAndWorkDate(userId, today);

        if (request.getLat() == null || request.getLng() == null
                || (Math.abs(request.getLat()) < 0.0001 && Math.abs(request.getLng()) < 0.0001)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Không thể xác định tọa độ GPS! Vui lòng bật định vị trước khi check-in khuôn mặt.");
        }

        FaceVerificationResult faceResult = verifyBankingLivenessAndFace(
                userId,
                request.getPhotoBase64(),
                request.getLivenessChallengeId(),
                request.getLivenessFrames()
        );
        String storedPhoto = resolveStoredFramePhoto(request.getPhotoBase64(), request.getLivenessFrames());
        if (!faceResult.isMatched()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    String.format(
                            "Xác thực khuôn mặt thất bại! Khuôn mặt không khớp với hồ sơ FaceID đã đăng ký (Độ khớp %.1f%%, yêu cầu >= %.1f%%). Vui lòng không chạy hộ tài khoản người khác!",
                            faceResult.similarityScore(), MIN_FACE_SIMILARITY_THRESHOLD));
        }

        now = LocalDateTime.now();
        AttendanceRecord attRecord = existingOpt.orElseGet(() -> AttendanceRecord.builder()
                .userId(userId)
                .employeeName(user.getFullName())
                .roleName("ROLE_INSTANT_DRIVER")
                .warehouseId(null)
                .warehouseName("Tài xế Hỏa tốc (Độc lập)")
                .workDate(today)
                .build());

        attRecord.setCheckInTime(now);
        attRecord.setCheckInPhotoUrl(storedPhoto);
        attRecord.setCheckInLat(request.getLat());
        attRecord.setCheckInLng(request.getLng());
        attRecord.setDistanceFromWarehouseKm(0.0);
        attRecord.setIsLocationValid(true);
        attRecord.setIsFaceMatched(true);
        attRecord.setFaceMatchConfidence(faceResult.similarityScore());
        attRecord.setStatus("CHECKED_IN");
        attRecord.setNotes(request.getNotes() != null && !request.getNotes().isBlank()
                ? request.getNotes()
                : "Check-in khuôn mặt trước ca chạy Hỏa tốc");

        return mapToResponse(attendanceRepository.save(attRecord));
    }

    @Override
    @Transactional
    public AttendanceResponse checkOut(CheckOutRequest request, Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy thông tin nhân viên!"));

        LocalDate today = LocalDate.now();
        AttendanceRecord attRecord = attendanceRepository.findByUserIdAndWorkDate(userId, today)
                .orElseThrow(() -> new IllegalStateException(
                        "Bạn chưa thực hiện Check-in ngày hôm nay! Vui lòng Check-in trước khi Check-out."));

        if (attRecord.getCheckOutTime() != null) {
            throw new IllegalStateException(
                    "Bạn đã hoàn thành Check-out ngày hôm nay lúc: " + attRecord.getCheckOutTime().toLocalTime());
        }

        // 1. Kiểm tra tọa độ GPS từ thiết bị
        if (request.getLat() == null || request.getLng() == null
                || (Math.abs(request.getLat()) < 0.0001 && Math.abs(request.getLng()) < 0.0001)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Không thể xác định tọa độ GPS của bạn! Vui lòng bật định vị trên thiết bị và bấm 'Cập nhật GPS'.");
        }

        // 2. Xác định kho bưu cục và kiểm tra bán kính địa lý (Geofencing)
        Warehouse wh = resolveUserWarehouse(user);
        if (wh == null || wh.getLatitude() == null || wh.getLongitude() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Tài khoản của bạn chưa được phân công bưu cục công tác hoặc kho chưa có tọa độ GPS! Vui lòng liên hệ quản lý để gán bưu cục trước khi chấm công.");
        }

        double distanceKm = calculateDistanceKm(request.getLat(), request.getLng(), wh.getLatitude(),
                wh.getLongitude());
        if (distanceKm > MAX_ALLOWED_DISTANCE_KM) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    String.format(
                            "Vị trí không hợp lệ! Bạn đang cách kho '%s' %.2f km (vượt quá bán kính cho phép %.2f km / %d mét). Chấm công bị từ chối! Vui lòng có mặt tại kho bưu cục để thực hiện.",
                            wh.getName(), distanceKm, MAX_ALLOWED_DISTANCE_KM, (int) (MAX_ALLOWED_DISTANCE_KM * 1000)));
        }

        // 3. Nhận diện và đối chiếu khuôn mặt + eKYC Liveness
        FaceVerificationResult faceResult = verifyBankingLivenessAndFace(
                userId,
                request.getPhotoBase64(),
                request.getLivenessChallengeId(),
                request.getLivenessFrames()
        );
        String storedPhoto = resolveStoredFramePhoto(request.getPhotoBase64(), request.getLivenessFrames());
        if (!faceResult.isMatched()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    String.format(
                            "Xác thực khuôn mặt thất bại! Khuôn mặt không khớp với hồ sơ FaceID đã đăng ký (Độ khớp đạt %.1f%%, yêu cầu >= %.1f%%). Vui lòng không chấm công hộ người khác!",
                            faceResult.similarityScore(), MIN_FACE_SIMILARITY_THRESHOLD));
        }

        // 4. Lưu bản ghi Check-out hợp lệ và tính thời gian làm việc
        LocalDateTime now = LocalDateTime.now();
        attRecord.setCheckOutTime(now);
        attRecord.setCheckOutPhotoUrl(storedPhoto);
        attRecord.setCheckOutLat(request.getLat());
        attRecord.setCheckOutLng(request.getLng());

        if (attRecord.getCheckInTime() != null) {
            Duration duration = Duration.between(attRecord.getCheckInTime(), now);
            double hours = duration.toMinutes() / 60.0;
            attRecord.setWorkHours(BigDecimal.valueOf(hours).setScale(2, RoundingMode.HALF_UP).doubleValue());
        }

        String status = now.toLocalTime().isBefore(LocalTime.of(17, 0)) ? "EARLY_LEAVE" : "COMPLETED";
        attRecord.setStatus(status);

        if (request.getNotes() != null && !request.getNotes().isBlank()) {
            String currentNotes = attRecord.getNotes() != null ? attRecord.getNotes() + " | " : "";
            attRecord.setNotes(currentNotes + "Checkout note: " + request.getNotes().trim());
        }

        AttendanceRecord saved = attendanceRepository.save(attRecord);
        log.info("Nhân viên {} check-out thành công: status={}, workHours={}",
                user.getFullName(), status, attRecord.getWorkHours());
        return mapToResponse(saved);
    }

    @Override
    @Transactional(readOnly = true)
    public AttendanceResponse getTodayAttendance(Long userId) {
        LocalDate today = LocalDate.now();
        return attendanceRepository.findByUserIdAndWorkDate(userId, today)
                .map(this::mapToResponse)
                .orElse(null);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AttendanceResponse> getMyAttendanceHistory(Long userId, Integer month, Integer year) {
        int m = month != null ? month : LocalDate.now().getMonthValue();
        int y = year != null ? year : LocalDate.now().getYear();

        LocalDate startDate = LocalDate.of(y, m, 1);
        LocalDate endDate = startDate.plusMonths(1).minusDays(1);

        return attendanceRepository.findByUserIdAndWorkDateBetweenOrderByWorkDateAsc(userId, startDate, endDate)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<AttendanceResponse> getWarehouseAttendance(Long warehouseId, LocalDate date,
            CustomUserDetails currentUser) {
        LocalDate targetDate = date != null ? date : LocalDate.now();
        return attendanceRepository.findByWarehouseIdAndWorkDateOrderByCheckInTimeDesc(warehouseId, targetDate).stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Override
    @Transactional
    public FaceProfileResponse registerOrUpdateFace(RegisterFaceRequest request, Long userId,
            CustomUserDetails currentUser) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException(ERR_EMPLOYEE_NOT_FOUND));

        // Shipper và nhân viên kho không được tự ý sửa ảnh FaceID của mình
        boolean isAdmin = hasAuthority(currentUser, ROLE_ADMIN);
        boolean isBranchManager = hasAuthority(currentUser, ROLE_BRANCH_MANAGER);
        boolean isPostOfficeManager = hasAuthority(currentUser, ROLE_POST_OFFICE_MANAGER);

        if (!isAdmin && !isBranchManager && !isPostOfficeManager) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Tài khoản Shipper / Nhân viên kho không có quyền tự đăng ký hoặc thay đổi ảnh FaceID! Vui lòng liên hệ Quản lý bưu cục hoặc Admin để được chụp ảnh cập nhật FaceID chính chủ.");
        }

        if (request.getFacePhotoBase64() == null || request.getFacePhotoBase64().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vui lòng chụp ảnh khuôn mặt trước khi đăng ký!");
        }

        BufferedImage img = decodeBase64ToImage(request.getFacePhotoBase64());
        if (img == null || img.getWidth() < 50 || img.getHeight() < 50) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Dữ liệu ảnh khuôn mặt mẫu không hợp lệ! Vui lòng chụp lại rõ nét.");
        }

        EmployeeFaceProfile profile = faceProfileRepository.findByUserId(userId)
                .orElseGet(() -> EmployeeFaceProfile.builder().userId(userId).build());

        profile.setFacePhotoUrl(request.getFacePhotoBase64());
        profile.setFaceFeatures("ENROLLED_SELF_MANAGER_" + user.getUsername());

        EmployeeFaceProfile saved = faceProfileRepository.save(profile);
        syncUserAvatarFromFacePhoto(user, request.getFacePhotoBase64());
        log.info("Đã cập nhật hồ sơ khuôn mặt nhân viên: {} (ID: {})", user.getFullName(), userId);

        return FaceProfileResponse.builder()
                .id(saved.getId())
                .userId(saved.getUserId())
                .facePhotoUrl(saved.getFacePhotoUrl())
                .isRegistered(true)
                .createdAt(saved.getCreatedAt())
                .updatedAt(saved.getUpdatedAt())
                .build();
    }

    @Override
    @Transactional
    public FaceProfileResponse registerOrUpdateFaceByManager(RegisterFaceRequest request, Long targetUserId,
            CustomUserDetails manager) {
        if (manager == null) {
            throw new IllegalArgumentException("Chưa xác thực tài khoản quản lý!");
        }
        User targetUser = userRepository.findById(targetUserId)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Không tìm thấy thông tin nhân viên với ID: " + targetUserId));

        verifyFaceRegistrationManagerScope(manager, targetUser);

        if (request.getFacePhotoBase64() == null || request.getFacePhotoBase64().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dữ liệu ảnh khuôn mặt mẫu không được để trống!");
        }

        BufferedImage img = decodeBase64ToImage(request.getFacePhotoBase64());
        if (img == null || img.getWidth() < 50 || img.getHeight() < 50) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Dữ liệu ảnh khuôn mặt mẫu không hợp lệ hoặc bị hỏng! Vui lòng chọn ảnh rõ nét.");
        }

        EmployeeFaceProfile profile = faceProfileRepository.findByUserId(targetUserId)
                .orElseGet(() -> EmployeeFaceProfile.builder().userId(targetUserId).build());

        profile.setFacePhotoUrl(request.getFacePhotoBase64());
        profile.setFaceFeatures("ENROLLED_BY_MANAGER_" + manager.getUsername());

        EmployeeFaceProfile saved = faceProfileRepository.save(profile);
        syncUserAvatarFromFacePhoto(targetUser, request.getFacePhotoBase64());
        log.info("Quản lý {} đã cập nhật hồ sơ FaceID cho nhân viên: {} (ID: {})",
                manager.getUsername(), targetUser.getFullName(), targetUserId);

        return FaceProfileResponse.builder()
                .id(saved.getId())
                .userId(saved.getUserId())
                .facePhotoUrl(saved.getFacePhotoUrl())
                .isRegistered(true)
                .createdAt(saved.getCreatedAt())
                .updatedAt(saved.getUpdatedAt())
                .build();
    }

    private void syncUserAvatarFromFacePhoto(User targetUser, String facePhotoBase64) {
        if (targetUser == null || facePhotoBase64 == null || facePhotoBase64.isBlank()) {
            return;
        }
        String resolvedAvatar = facePhotoBase64;
        if (cloudinaryUploadService != null && !facePhotoBase64.startsWith("http")) {
            try {
                resolvedAvatar = cloudinaryUploadService.uploadBase64Image(
                        facePhotoBase64,
                        "rikkei-post/avatars",
                        "driver_" + targetUser.getId()
                );
            } catch (Exception ex) {
                log.warn("Không thể upload ảnh avatar FaceID lên Cloudinary (dùng ảnh gốc): {}", ex.getMessage());
            }
        }
        targetUser.setAvatarUrl(resolvedAvatar);
        userRepository.save(targetUser);
    }

    private boolean hasAuthority(CustomUserDetails user, String role) {
        return user != null && user.getAuthorities().stream().anyMatch(a -> a.getAuthority().equalsIgnoreCase(role));
    }

    private void verifyFaceRegistrationManagerScope(CustomUserDetails manager, User targetUser) {
        if (manager == null) {
            throw new IllegalArgumentException("Chưa xác thực tài khoản quản lý!");
        }
        if (hasAuthority(manager, ROLE_ADMIN)) {
            return;
        }
        boolean targetIsInstantDriver = targetUser.getRoles() != null && targetUser.getRoles().stream()
                .anyMatch(r -> "ROLE_INSTANT_DRIVER".equalsIgnoreCase(r.getRoleName()));
        if (targetIsInstantDriver && (hasAuthority(manager, ROLE_BRANCH_MANAGER) || hasAuthority(manager, ROLE_POST_OFFICE_MANAGER))) {
            return;
        }
        User managerEntity = userRepository.findById(manager.getId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy tài khoản quản lý!"));

        if (hasAuthority(manager, ROLE_POST_OFFICE_MANAGER)) {
            if (managerEntity.getAssignedPostOfficeId() == null
                    || !managerEntity.getAssignedPostOfficeId().equals(targetUser.getAssignedPostOfficeId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Bạn chỉ có quyền cập nhật FaceID cho nhân viên thuộc bưu cục do bạn quản lý!");
            }
            return;
        }
        if (hasAuthority(manager, ROLE_BRANCH_MANAGER)) {
            if (managerEntity.getManagedProvinceId() == null
                    || !managerEntity.getManagedProvinceId().equals(targetUser.getManagedProvinceId())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Bạn chỉ có quyền cập nhật FaceID cho nhân viên thuộc chi nhánh tỉnh do bạn quản lý!");
            }
            return;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "Bạn không có quyền quản lý hồ sơ FaceID của nhân viên!");
    }

    @Override
    @Transactional(readOnly = true)
    public FaceProfileResponse getFaceProfile(Long userId) {
        return faceProfileRepository.findByUserId(userId)
                .map(p -> FaceProfileResponse.builder()
                        .id(p.getId())
                        .userId(p.getUserId())
                        .facePhotoUrl(p.getFacePhotoUrl())
                        .isRegistered(true)
                        .createdAt(p.getCreatedAt())
                        .updatedAt(p.getUpdatedAt())
                        .build())
                .orElse(FaceProfileResponse.builder()
                        .userId(userId)
                        .isRegistered(false)
                        .build());
    }

    private Warehouse resolveUserWarehouse(User user) {
        if (user.getAssignedPostOfficeId() != null) {
            Warehouse wh = warehouseRepository.findById(user.getAssignedPostOfficeId()).orElse(null);
            if (wh != null) {
                return wh;
            }
        }
        if (user.getManagedProvinceId() != null) {
            List<Warehouse> list = warehouseRepository.findByProvinceIdAndIsActiveTrue(user.getManagedProvinceId());
            if (!list.isEmpty()) {
                return list.get(0);
            }
        }
        Warehouse byName = matchWarehouseByPostOfficeName(user.getPostOfficeName());
        if (byName != null) {
            return byName;
        }
        boolean isAdmin = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> r.getRoleName().equalsIgnoreCase(ROLE_ADMIN));
        if (isAdmin) {
            List<Warehouse> all = warehouseRepository.findByIsActiveTrue();
            return all.isEmpty() ? null : all.get(0);
        }
        return null;
    }

    private Warehouse matchWarehouseByPostOfficeName(String postOfficeName) {
        if (postOfficeName == null || postOfficeName.isBlank()) {
            return null;
        }
        String pName = postOfficeName.toLowerCase().trim();
        for (Warehouse w : warehouseRepository.findByIsActiveTrue()) {
            String wName = w.getName().toLowerCase().trim();
            if (wName.contains(pName) || pName.contains(wName)) {
                return w;
            }
        }
        return null;
    }

    private String resolveStoredFramePhoto(String photoBase64, List<String> livenessFrames) {
        if (photoBase64 != null && !photoBase64.isBlank()) {
            return photoBase64;
        }
        if (livenessFrames != null && !livenessFrames.isEmpty()) {
            return livenessFrames.get(0);
        }
        return null;
    }

    private FaceVerificationResult verifyBankingLivenessAndFace(
            Long userId,
            String photoBase64,
            String challengeId,
            List<String> livenessFrames
    ) {
        Optional<EmployeeFaceProfile> profileOpt = faceProfileRepository.findByUserId(userId);
        if (profileOpt.isEmpty() || profileOpt.get().getFacePhotoUrl() == null
                || profileOpt.get().getFacePhotoUrl().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Tài khoản của bạn chưa được Quản lý bưu cục hoặc Admin đăng ký khuôn mặt mẫu FaceID! Vui lòng liên hệ Quản lý bưu cục để được chụp ảnh cập nhật FaceID trước khi chấm công.");
        }

        String baselinePhoto = profileOpt.get().getFacePhotoUrl();
        String primaryLivePhoto = resolveStoredFramePhoto(photoBase64, livenessFrames);

        if (requireLiveness) {
            if (challengeId == null || challengeId.isBlank()
                    || livenessFrames == null || livenessFrames.size() < 2) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Yêu cầu xác thực thực thể sống eKYC trực tiếp từ camera (Nhìn thẳng & cử động theo hướng dẫn). Không chấp nhận ảnh tĩnh hoặc ảnh chọn từ thư viện!");
            }

            StoredLivenessChallenge challenge = consumeLivenessChallenge(challengeId, userId);
            String raw0 = livenessFrames.get(0);
            String raw1 = livenessFrames.get(1);
            String raw2 = livenessFrames.size() >= 3 ? livenessFrames.get(2) : null;

            if (raw0 == null || raw0.isBlank() || raw1 == null || raw1.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Thiếu khung hình xác thực eKYC! Vui lòng thực hiện đủ các bước trước camera.");
            }

            String hash0 = sha256Hex(raw0);
            String hash1 = sha256Hex(raw1);
            String hash2 = raw2 != null && !raw2.isBlank() ? sha256Hex(raw2) : null;
            String baseHash = sha256Hex(baselinePhoto);
            if (hash0.equals(hash1) || (hash2 != null && (hash1.equals(hash2) || hash0.equals(hash2)))) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Phát hiện khung hình trùng lặp bất thường (nghi vấn giả mạo video/ảnh tĩnh)! Vui lòng thực hiện trực tiếp qua camera.");
            }
            if (hash0.equals(baseHash) || hash1.equals(baseHash) || baseHash.equals(hash2)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Phát hiện sử dụng lại ảnh hồ sơ mẫu FaceID! Bắt buộc chụp trực tiếp người thật trước camera.");
            }

            BufferedImage img0 = decodeImageSource(raw0);
            BufferedImage img1 = decodeImageSource(raw1);
            BufferedImage img2 = (raw2 != null && !raw2.isBlank()) ? decodeImageSource(raw2) : null;
            if (img0 == null || img1 == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Không thể phân tích khung hình camera eKYC! Vui lòng thử chụp lại rõ nét.");
            }

            validateFrameAntiSpoofing(img0, 1);
            validateFrameAntiSpoofing(img1, 2);
            if (img2 != null) {
                validateFrameAntiSpoofing(img2, 3);
            }
            validateMultiFrameLivenessMotion(img0, img1, img2, challenge.actionCodes());

            primaryLivePhoto = raw0;
        } else if (primaryLivePhoto == null || primaryLivePhoto.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Vui lòng chụp ảnh khuôn mặt trước khi thực hiện chấm công!");
        }

        double similarity = computeImageSimilarity(baselinePhoto, primaryLivePhoto);
        boolean matched = similarity >= MIN_FACE_SIMILARITY_THRESHOLD;
        return new FaceVerificationResult(matched, similarity);
    }

    private StoredLivenessChallenge consumeLivenessChallenge(String challengeId, Long userId) {
        StoredLivenessChallenge challenge = localChallengeStore.remove(challengeId);
        if (challenge == null && redisService != null) {
            Object raw = redisService.get(REDIS_LIVENESS_PREFIX + challengeId);
            if (raw != null) {
                String[] parts = raw.toString().split("\\|");
                if (parts.length == 3) {
                    try {
                        Long uid = Long.parseLong(parts[0]);
                        List<String> codes = Arrays.asList(parts[1].split(","));
                        long exp = Long.parseLong(parts[2]);
                        challenge = new StoredLivenessChallenge(challengeId, uid, codes, exp);
                    } catch (NumberFormatException ignored) {
                        challenge = null;
                    }
                }
            }
        }
        if (redisService != null) {
            redisService.delete(REDIS_LIVENESS_PREFIX + challengeId);
        }

        if (challenge == null || !userId.equals(challenge.userId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Phiên xác thực eKYC không tồn tại hoặc đã được sử dụng! Vui lòng bấm Thử lại để tạo phiên mới.");
        }
        if (Instant.now().getEpochSecond() > challenge.expiresAtEpochSec()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Phiên xác thực eKYC đã hết hạn! Vui lòng thực hiện lại xác thực 3 bước.");
        }
        return challenge;
    }

    private void validateFrameAntiSpoofing(BufferedImage img, int stepNum) {
        if (img.getWidth() < 80 || img.getHeight() < 80) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Độ phân giải ảnh bước " + stepNum + " quá thấp! Vui lòng mở camera rõ nét.");
        }
        BufferedImage faceCrop = extractCenterFaceCrop(img);
        int[][] gray = toGrayscaleMatrix(faceCrop, 64, 64);

        long sum = 0;
        int brightClipped = 0;
        int gridOscillations = 0;
        int totalPixels = 64 * 64;
        for (int y = 0; y < 64; y++) {
            for (int x = 0; x < 64; x++) {
                int v = gray[y][x];
                sum += v;
                if (v >= 253) {
                    brightClipped++;
                }
                if (x >= 1 && x < 63) {
                    int lap = Math.abs(gray[y][x - 1] - 2 * v + gray[y][x + 1]);
                    if (lap > 36 && Math.abs(gray[y][x - 1] - gray[y][x + 1]) < 12) {
                        gridOscillations++;
                    }
                }
            }
        }

        double mean = (double) sum / totalPixels;
        double varSum = 0;
        for (int y = 0; y < 64; y++) {
            for (int x = 0; x < 64; x++) {
                double d = gray[y][x] - mean;
                varSum += d * d;
            }
        }
        double stdDev = Math.sqrt(varSum / totalPixels);

        if (mean < 13.0 || mean > 242.0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Ánh sáng khuôn mặt bước " + stepNum + " quá tối hoặc chói lóa. Vui lòng bật trợ sáng màn hình hoặc hướng mặt về nguồn sáng!");
        }
        if (stdDev < 7.2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Không phát hiện chi tiết khuôn mặt rõ ràng ở bước " + stepNum + " (nghi vấn che camera hoặc ảnh phẳng). Vui lòng thử lại!");
        }
        if ((double) brightClipped / totalPixels > 0.38) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Phát hiện ánh sáng chói phản chiếu bất thường (nghi vấn chụp lại màn hình điện thoại / ảnh bóng). Vui lòng xác thực trực tiếp!");
        }
        if ((double) gridOscillations / totalPixels > 0.28) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Phát hiện nhiễu vân lưới màn hình Moiré (nghi vấn quay/chụp từ màn hình khác). Vui lòng xác thực bằng khuôn mặt thật!");
        }
    }

    private void validateMultiFrameLivenessMotion(
            BufferedImage img0,
            BufferedImage img1,
            BufferedImage img2,
            List<String> actionCodes
    ) {
        int size = 32;
        int[][] c0 = toNormalizedCenterMatrix(img0, size);
        int[][] c1 = toNormalizedCenterMatrix(img1, size);

        double diff01 = computeNormalizedMotionDiff(c0, c1, size);
        double peakDiff = diff01;

        if (img2 != null) {
            int[][] c2 = toNormalizedCenterMatrix(img2, size);
            double diff02 = computeNormalizedMotionDiff(c0, c2, size);
            peakDiff = Math.max(diff01, diff02);
            if (diff02 > MAX_SCENE_SWAP_DIFF) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Phát hiện thay đổi khung cảnh bất thường trong lúc xác thực eKYC! Vui lòng giữ khuôn mặt ổn định trong khung hình oval.");
            }
            double sim02 = computeCenterSimilarityWithMirror(c0, c2, size);
            if (sim02 < MIN_INTRA_SESSION_SIMILARITY) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Khuôn mặt không nhất quán giữa các bước xác thực eKYC! Vui lòng giữ chính chủ trong suốt phiên check-in.");
            }
        }

        if (peakDiff < MIN_FRAME_MOTION_DIFF) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    String.format(
                            "Phát hiện khuôn mặt đứng yên (độ biến thiên %.1f%%) — nghi vấn dùng ảnh cũ / ảnh in / màn hình tĩnh! Vui lòng cử động nhẹ đúng theo hướng dẫn.",
                            peakDiff));
        }

        if (diff01 > MAX_SCENE_SWAP_DIFF) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Phát hiện thay đổi khung cảnh bất thường trong lúc xác thực eKYC! Vui lòng giữ khuôn mặt ổn định trong khung hình oval.");
        }

        // Verify directional horizontal shift when head turn was challenged
        double centroid0 = computeHorizontalCentroid(c0, size);
        double centroid1 = computeHorizontalCentroid(c1, size);
        if (actionCodes != null && actionCodes.size() >= 2) {
            String code1 = actionCodes.get(1);
            if (("TURN_LEFT".equals(code1) || "TURN_RIGHT".equals(code1))
                    && Math.abs(centroid1 - centroid0) < 0.14 && diff01 < 3.0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Không nhận diện được cử động quay mặt bước 2! Vui lòng quay nhẹ khuôn mặt theo hướng dẫn.");
            }
        }

        // Intra-session continuity: frames must belong to the same session subject
        double sim01 = computeCenterSimilarityWithMirror(c0, c1, size);
        if (sim01 < MIN_INTRA_SESSION_SIMILARITY) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Khuôn mặt không nhất quán giữa các bước xác thực eKYC! Vui lòng giữ chính chủ trong suốt phiên check-in.");
        }
    }

    /**
     * Thuật toán so khớp tương đồng ảnh khuôn mặt:
     * Tự động xoay thẳng theo JPEG EXIF, tìm kiếm căn chỉnh đa tỷ lệ/vị trí trên vùng khuôn mặt trung tâm,
     * chuẩn hóa ánh sáng và hỗ trợ đối chiếu lật gương (camera trước).
     */
    private double computeImageSimilarity(String imgSourceA, String imgSourceB) {
        try {
            BufferedImage imgA = decodeImageSource(imgSourceA);
            BufferedImage imgB = decodeImageSource(imgSourceB);
            if (imgA == null || imgB == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Dữ liệu ảnh chụp không hợp lệ hoặc không thể phân tích! Vui lòng chụp lại rõ nét.");
            }

            int size = 32;
            int[][] normA = toNormalizedCenterMatrix(imgA, size);
            double bestScore = computeCenterSimilarityWithMirror(normA, toNormalizedCenterMatrix(imgB, size), size);

            // Search small alignment offsets & scales so slight phone framing shifts still match the real driver
            double[] scales = {0.90, 1.0, 1.12};
            double[][] offsets = {
                    {-0.06, 0.0}, {0.06, 0.0},
                    {0.0, -0.06}, {0.0, 0.06}
            };
            for (double scale : scales) {
                if (Double.compare(scale, 1.0) != 0) {
                    int[][] normB = toNormalizedCenterMatrixWithTransform(imgB, size, 0.0, 0.0, scale);
                    bestScore = Math.max(bestScore, computeCenterSimilarityWithMirror(normA, normB, size));
                }
            }
            for (double[] off : offsets) {
                int[][] normB = toNormalizedCenterMatrixWithTransform(imgB, size, off[0], off[1], 1.0);
                bestScore = Math.max(bestScore, computeCenterSimilarityWithMirror(normA, normB, size));
            }

            double finalScore = Math.min(99.9, Math.max(0.0, bestScore));
            return Math.round(finalScore * 10.0) / 10.0;
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception e) {
            log.error("Lỗi thuật toán so khớp khuôn mặt: ", e);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Không thể xử lý ảnh khuôn mặt để đối soát! Vui lòng chụp lại rõ nét.");
        }
    }

    private double computeCenterSimilarityWithMirror(int[][] normA, int[][] normB, int size) {
        double directScore = scoreNormalizedMatrices(normA, normB, size);
        int[][] mirroredB = mirrorHorizontally(normB, size);
        double mirroredScore = scoreNormalizedMatrices(normA, mirroredB, size);
        return Math.max(directScore, mirroredScore);
    }

    private double scoreNormalizedMatrices(int[][] grayA, int[][] grayB, int size) {
        double dHashScore = computeDHashScore(grayA, grayB, size);
        double[] centerScores = computeCenterNccAndPixelScores(grayA, grayB);
        double edgeNccScore = computeEdgeStructureNcc(grayA, grayB, size);
        return (0.25 * dHashScore) + (0.45 * centerScores[0]) + (0.20 * edgeNccScore) + (0.10 * centerScores[1]);
    }

    private double computeEdgeStructureNcc(int[][] grayA, int[][] grayB, int size) {
        int start = 4;
        int end = size - 4;
        int count = (end - start) * (end - start);
        double[] edgeA = new double[count];
        double[] edgeB = new double[count];
        double meanA = 0.0;
        double meanB = 0.0;
        int idx = 0;
        for (int r = start; r < end; r++) {
            for (int c = start; c < end; c++) {
                double gxA = Math.abs(grayA[r][c + 1] - grayA[r][c - 1]);
                double gyA = Math.abs(grayA[r + 1][c] - grayA[r - 1][c]);
                double gxB = Math.abs(grayB[r][c + 1] - grayB[r][c - 1]);
                double gyB = Math.abs(grayB[r + 1][c] - grayB[r - 1][c]);
                double ea = gxA + gyA;
                double eb = gxB + gyB;
                edgeA[idx] = ea;
                edgeB[idx] = eb;
                meanA += ea;
                meanB += eb;
                idx++;
            }
        }
        meanA /= count;
        meanB /= count;
        double num = 0.0;
        double denA = 0.0;
        double denB = 0.0;
        for (int i = 0; i < count; i++) {
            double da = edgeA[i] - meanA;
            double db = edgeB[i] - meanB;
            num += da * db;
            denA += da * da;
            denB += db * db;
        }
        double ncc = (denA > 0 && denB > 0) ? (num / (Math.sqrt(denA) * Math.sqrt(denB))) : 0.0;
        return Math.max(0.0, Math.min(100.0, ((ncc + 1.0) / 2.0) * 100.0));
    }

    private int[][] mirrorHorizontally(int[][] src, int size) {
        int[][] out = new int[size][size];
        for (int r = 0; r < size; r++) {
            for (int c = 0; c < size; c++) {
                out[r][c] = src[r][size - 1 - c];
            }
        }
        return out;
    }

    private BufferedImage extractCenterFaceCrop(BufferedImage src) {
        return extractCenterFaceCropWithTransform(src, 0.0, 0.0, 1.0);
    }

    private BufferedImage extractCenterFaceCropWithTransform(
            BufferedImage src,
            double shiftXRatio,
            double shiftYRatio,
            double scale
    ) {
        int w = src.getWidth();
        int h = src.getHeight();
        int cropW = Math.max(40, Math.min(w, (int) Math.round((w * 0.64) / scale)));
        int cropH = Math.max(40, Math.min(h, (int) Math.round((h * 0.72) / scale)));
        int startX = (int) Math.round(((w - cropW) / 2.0) + (w * shiftXRatio));
        int startY = (int) Math.round(((h - cropH) * 0.42) + (h * shiftYRatio));
        startX = Math.max(0, Math.min(w - cropW, startX));
        startY = Math.max(0, Math.min(h - cropH, startY));
        return src.getSubimage(startX, startY, cropW, cropH);
    }

    private int[][] toNormalizedCenterMatrix(BufferedImage img, int size) {
        return toNormalizedCenterMatrixWithTransform(img, size, 0.0, 0.0, 1.0);
    }

    private int[][] toNormalizedCenterMatrixWithTransform(
            BufferedImage img,
            int size,
            double shiftXRatio,
            double shiftYRatio,
            double scale
    ) {
        BufferedImage crop = extractCenterFaceCropWithTransform(img, shiftXRatio, shiftYRatio, scale);
        int[][] raw = toGrayscaleMatrix(crop, size, size);

        // 1. Khử nhiễu hạt ISO (3x3 Gaussian blur) khi chụp ở điều kiện thiếu sáng
        int[][] smoothed = new int[size][size];
        for (int r = 0; r < size; r++) {
            for (int c = 0; c < size; c++) {
                if (r == 0 || c == 0 || r == size - 1 || c == size - 1) {
                    smoothed[r][c] = raw[r][c];
                } else {
                    int weighted = raw[r - 1][c - 1] + 2 * raw[r - 1][c] + raw[r - 1][c + 1]
                            + 2 * raw[r][c - 1] + 4 * raw[r][c] + 2 * raw[r][c + 1]
                            + raw[r + 1][c - 1] + 2 * raw[r + 1][c] + raw[r + 1][c + 1];
                    smoothed[r][c] = weighted / 16;
                }
            }
        }

        // 2. Bù sáng Gamma thích ứng khi khuôn mặt hơi tối (mean < 112)
        double preMean = 0.0;
        int n = size * size;
        for (int r = 0; r < size; r++) {
            for (int c = 0; c < size; c++) {
                preMean += smoothed[r][c];
            }
        }
        preMean /= n;
        if (preMean < 112.0) {
            double safeMeanNorm = Math.max(10.0, preMean) / 255.0;
            double gamma = Math.max(0.42, Math.min(1.0, Math.log(0.48) / Math.log(safeMeanNorm)));
            for (int r = 0; r < size; r++) {
                for (int c = 0; c < size; c++) {
                    double corrected = 255.0 * Math.pow(smoothed[r][c] / 255.0, gamma);
                    smoothed[r][c] = Math.max(0, Math.min(255, (int) Math.round(corrected)));
                }
            }
        }

        // 3. Cân bằng tương phản cục bộ 2x2 (giảm bóng đổ lệch sáng một bên mặt)
        int half = size / 2;
        int[][] localNorm = new int[size][size];
        for (int qR = 0; qR < 2; qR++) {
            for (int qC = 0; qC < 2; qC++) {
                int rStart = qR * half;
                int rEnd = (qR == 1) ? size : half;
                int cStart = qC * half;
                int cEnd = (qC == 1) ? size : half;
                int qCount = (rEnd - rStart) * (cEnd - cStart);
                double qMean = 0.0;
                for (int r = rStart; r < rEnd; r++) {
                    for (int c = cStart; c < cEnd; c++) {
                        qMean += smoothed[r][c];
                    }
                }
                qMean /= qCount;
                double qVar = 0.0;
                for (int r = rStart; r < rEnd; r++) {
                    for (int c = cStart; c < cEnd; c++) {
                        double d = smoothed[r][c] - qMean;
                        qVar += d * d;
                    }
                }
                double qStd = Math.max(10.0, Math.sqrt(qVar / qCount));
                for (int r = rStart; r < rEnd; r++) {
                    for (int c = cStart; c < cEnd; c++) {
                        double z = ((smoothed[r][c] - qMean) / qStd) * 44.0 + 128.0;
                        localNorm[r][c] = Math.max(0, Math.min(255, (int) Math.round(z)));
                    }
                }
            }
        }

        // 4. Trộn 50% chuẩn hóa toàn cục + 50% chuẩn hóa cục bộ
        double gMean = 0.0;
        for (int r = 0; r < size; r++) {
            for (int c = 0; c < size; c++) {
                gMean += smoothed[r][c];
            }
        }
        gMean /= n;
        double gVar = 0.0;
        for (int r = 0; r < size; r++) {
            for (int c = 0; c < size; c++) {
                double d = smoothed[r][c] - gMean;
                gVar += d * d;
            }
        }
        double gStd = Math.max(10.0, Math.sqrt(gVar / n));

        int[][] normalized = new int[size][size];
        for (int r = 0; r < size; r++) {
            for (int c = 0; c < size; c++) {
                double gz = ((smoothed[r][c] - gMean) / gStd) * 46.0 + 128.0;
                double blended = 0.55 * gz + 0.45 * localNorm[r][c];
                normalized[r][c] = Math.max(0, Math.min(255, (int) Math.round(blended)));
            }
        }
        return normalized;
    }

    private double computeNormalizedMotionDiff(int[][] a, int[][] b, int size) {
        long diffSum = 0;
        int start = 4;
        int end = size - 4;
        int count = (end - start) * (end - start);
        for (int r = start; r < end; r++) {
            for (int c = start; c < end; c++) {
                diffSum += Math.abs(a[r][c] - b[r][c]);
            }
        }
        return ((double) diffSum / count) / 255.0 * 100.0;
    }

    private double computeHorizontalCentroid(int[][] mat, int size) {
        double weighted = 0.0;
        double weightSum = 0.0;
        for (int r = 4; r < size - 4; r++) {
            for (int c = 4; c < size - 5; c++) {
                double edge = Math.abs(mat[r][c + 1] - mat[r][c]) + 1.0;
                weighted += c * edge;
                weightSum += edge;
            }
        }
        return weightSum > 0 ? (weighted / weightSum) : (size / 2.0);
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            String clean = input == null ? "" : input.replaceAll("\\s+", "");
            byte[] digest = md.digest(clean.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            return String.valueOf(input != null ? input.hashCode() : 0);
        }
    }

    private BufferedImage decodeImageSource(String source) {
        if (source == null || source.isBlank()) {
            return null;
        }
        String trimmed = source.trim();
        try {
            if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                return ImageIO.read(URI.create(trimmed).toURL());
            }
            String clean = trimmed;
            if (clean.contains(",")) {
                clean = clean.substring(clean.indexOf(",") + 1);
            }
            clean = clean.replaceAll("\\s+", "");
            byte[] bytes = Base64.getMimeDecoder().decode(clean);
            BufferedImage raw = ImageIO.read(new ByteArrayInputStream(bytes));
            return applyJpegExifOrientation(bytes, raw);
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Đọc thẻ EXIF Orientation (0x0112) từ byte JPEG để tự xoay thẳng ảnh chụp dọc từ điện thoại Android/iOS.
     */
    private BufferedImage applyJpegExifOrientation(byte[] jpegBytes, BufferedImage image) {
        if (image == null || jpegBytes == null || jpegBytes.length < 12) {
            return image;
        }
        int orientation = readJpegExifOrientation(jpegBytes);
        if (orientation <= 1 || orientation > 8) {
            return image;
        }
        int w = image.getWidth();
        int h = image.getHeight();
        AffineTransform tx = new AffineTransform();
        int targetW = w;
        int targetH = h;
        switch (orientation) {
            case 2 -> { // Flip X
                tx.scale(-1.0, 1.0);
                tx.translate(-w, 0);
            }
            case 3 -> { // Rotate 180
                tx.translate(w, h);
                tx.rotate(Math.PI);
            }
            case 4 -> { // Flip Y
                tx.scale(1.0, -1.0);
                tx.translate(0, -h);
            }
            case 5 -> { // Transpose
                targetW = h;
                targetH = w;
                tx.rotate(-Math.PI / 2);
                tx.scale(-1.0, 1.0);
            }
            case 6 -> { // Rotate 90 CW
                targetW = h;
                targetH = w;
                tx.translate(h, 0);
                tx.rotate(Math.PI / 2);
            }
            case 7 -> { // Transverse
                targetW = h;
                targetH = w;
                tx.scale(-1.0, 1.0);
                tx.translate(-h, 0);
                tx.translate(0, w);
                tx.rotate(3 * Math.PI / 2);
            }
            case 8 -> { // Rotate 270 CW
                targetW = h;
                targetH = w;
                tx.translate(0, w);
                tx.rotate(3 * Math.PI / 2);
            }
            default -> {
                return image;
            }
        }
        BufferedImage dest = new BufferedImage(targetW, targetH, BufferedImage.TYPE_INT_RGB);
        AffineTransformOp op = new AffineTransformOp(tx, AffineTransformOp.TYPE_BILINEAR);
        return op.filter(image, dest);
    }

    private int readJpegExifOrientation(byte[] data) {
        if ((data[0] & 0xFF) != 0xFF || (data[1] & 0xFF) != 0xD8) {
            return 1;
        }
        int offset = 2;
        while (offset + 4 < data.length) {
            if ((data[offset] & 0xFF) != 0xFF) break;
            int marker = data[offset + 1] & 0xFF;
            offset += 2;
            if (marker == 0xD9 || marker == 0xDA) break;
            if (offset + 2 > data.length) break;
            int len = ((data[offset] & 0xFF) << 8) | (data[offset + 1] & 0xFF);
            if (len < 2 || offset + len > data.length) break;

            if (marker == 0xE1 && len > 8) {
                if (data[offset + 2] == 'E' && data[offset + 3] == 'x'
                        && data[offset + 4] == 'i' && data[offset + 5] == 'f') {
                    int tiffStart = offset + 8;
                    if (tiffStart + 8 <= data.length) {
                        boolean littleEndian = data[tiffStart] == 'I' && data[tiffStart + 1] == 'I';
                        boolean bigEndian = data[tiffStart] == 'M' && data[tiffStart + 1] == 'M';
                        if (littleEndian || bigEndian) {
                            int ifdOffset = readInt32(data, tiffStart + 4, littleEndian);
                            int dirStart = tiffStart + ifdOffset;
                            if (dirStart >= tiffStart && dirStart + 2 <= data.length) {
                                int entries = readUInt16(data, dirStart, littleEndian);
                                for (int i = 0; i < entries; i++) {
                                    int entryPos = dirStart + 2 + i * 12;
                                    if (entryPos + 12 > data.length) break;
                                    int tag = readUInt16(data, entryPos, littleEndian);
                                    if (tag == 0x0112) {
                                        return readUInt16(data, entryPos + 8, littleEndian);
                                    }
                                }
                            }
                        }
                    }
                }
            }
            offset += len;
        }
        return 1;
    }

    private int readUInt16(byte[] buf, int pos, boolean littleEndian) {
        return littleEndian
                ? ((buf[pos] & 0xFF) | ((buf[pos + 1] & 0xFF) << 8))
                : (((buf[pos] & 0xFF) << 8) | (buf[pos + 1] & 0xFF));
    }

    private int readInt32(byte[] buf, int pos, boolean littleEndian) {
        return littleEndian
                ? ((buf[pos] & 0xFF) | ((buf[pos + 1] & 0xFF) << 8)
                    | ((buf[pos + 2] & 0xFF) << 16) | ((buf[pos + 3] & 0xFF) << 24))
                : (((buf[pos] & 0xFF) << 24) | ((buf[pos + 1] & 0xFF) << 16)
                    | ((buf[pos + 2] & 0xFF) << 8) | (buf[pos + 3] & 0xFF));
    }

    private BufferedImage decodeBase64ToImage(String base64Data) {
        return decodeImageSource(base64Data);
    }

    private double computeDHashScore(int[][] grayA, int[][] grayB, int size) {
        int dHashDiff = 0;
        int totalDHashBits = size * (size - 1);
        for (int r = 0; r < size; r++) {
            for (int c = 0; c < size - 1; c++) {
                if ((grayA[r][c] > grayA[r][c + 1]) != (grayB[r][c] > grayB[r][c + 1])) {
                    dHashDiff++;
                }
            }
        }
        return 100.0 * (1.0 - ((double) dHashDiff / totalDHashBits));
    }

    private double[] computeCenterNccAndPixelScores(int[][] grayA, int[][] grayB) {
        int centerStart = 6;
        int centerEnd = 26;
        int centerPixels = (centerEnd - centerStart) * (centerEnd - centerStart);
        long sumDiff = 0;
        double meanA = 0;
        double meanB = 0;
        for (int r = centerStart; r < centerEnd; r++) {
            for (int c = centerStart; c < centerEnd; c++) {
                meanA += grayA[r][c];
                meanB += grayB[r][c];
                sumDiff += Math.abs(grayA[r][c] - grayB[r][c]);
            }
        }
        meanA /= centerPixels;
        meanB /= centerPixels;

        double num = 0.0;
        double denA = 0.0;
        double denB = 0.0;
        for (int r = centerStart; r < centerEnd; r++) {
            for (int c = centerStart; c < centerEnd; c++) {
                double a = grayA[r][c] - meanA;
                double b = grayB[r][c] - meanB;
                num += a * b;
                denA += a * a;
                denB += b * b;
            }
        }
        double ncc = (denA > 0 && denB > 0) ? (num / (Math.sqrt(denA) * Math.sqrt(denB))) : 0.0;
        double nccScore = Math.max(0.0, Math.min(100.0, ((ncc + 1.0) / 2.0) * 100.0));
        double pixelDiffScore = Math.max(0.0, 100.0 - (((double) sumDiff / centerPixels) / 255.0 * 100.0));
        return new double[]{nccScore, pixelDiffScore};
    }

    private int[][] toGrayscaleMatrix(BufferedImage src, int width, int height) {
        BufferedImage resized = new BufferedImage(width, height, BufferedImage.TYPE_BYTE_GRAY);
        Graphics2D g2d = resized.createGraphics();
        g2d.drawImage(src.getScaledInstance(width, height, Image.SCALE_SMOOTH), 0, 0, null);
        g2d.dispose();

        int[][] matrix = new int[height][width];
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                matrix[y][x] = resized.getRaster().getSample(x, y, 0);
            }
        }
        return matrix;
    }

    private double calculateDistanceKm(double lat1, double lon1, double lat2, double lon2) {
        final int R = 6371; // Bán kính Trái Đất (km)
        double latDistance = Math.toRadians(lat2 - lat1);
        double lonDistance = Math.toRadians(lon2 - lon1);
        double a = Math.sin(latDistance / 2) * Math.sin(latDistance / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                        * Math.sin(lonDistance / 2) * Math.sin(lonDistance / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    private AttendanceResponse mapToResponse(AttendanceRecord r) {
        return AttendanceResponse.builder()
                .id(r.getId())
                .userId(r.getUserId())
                .employeeName(r.getEmployeeName())
                .roleName(r.getRoleName())
                .warehouseId(r.getWarehouseId())
                .warehouseName(r.getWarehouseName())
                .workDate(r.getWorkDate())
                .checkInTime(r.getCheckInTime())
                .checkOutTime(r.getCheckOutTime())
                .checkInPhotoUrl(r.getCheckInPhotoUrl())
                .checkOutPhotoUrl(r.getCheckOutPhotoUrl())
                .checkInLat(r.getCheckInLat())
                .checkInLng(r.getCheckInLng())
                .checkOutLat(r.getCheckOutLat())
                .checkOutLng(r.getCheckOutLng())
                .distanceFromWarehouseKm(r.getDistanceFromWarehouseKm())
                .isLocationValid(r.getIsLocationValid())
                .isFaceMatched(r.getIsFaceMatched())
                .faceMatchConfidence(r.getFaceMatchConfidence())
                .workHours(r.getWorkHours())
                .status(r.getStatus())
                .notes(r.getNotes())
                .createdAt(r.getCreatedAt())
                .build();
    }

    private record StoredLivenessChallenge(
            String challengeId,
            Long userId,
            List<String> actionCodes,
            long expiresAtEpochSec
    ) {}

    private record FaceVerificationResult(boolean isMatched, double similarityScore) {
    }
}
