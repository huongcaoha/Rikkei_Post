package vn.rikkei.post.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;
import vn.rikkei.post.dto.attendance.AttendanceResponse;
import vn.rikkei.post.dto.attendance.CheckInRequest;
import vn.rikkei.post.dto.attendance.LivenessChallengeResponse;
import vn.rikkei.post.entity.AttendanceRecord;
import vn.rikkei.post.entity.EmployeeFaceProfile;
import vn.rikkei.post.entity.Role;
import vn.rikkei.post.entity.User;
import vn.rikkei.post.repository.AttendanceRecordRepository;
import vn.rikkei.post.repository.EmployeeFaceProfileRepository;
import vn.rikkei.post.repository.UserRepository;
import vn.rikkei.post.repository.WarehouseRepository;
import vn.rikkei.post.service.impl.AttendanceServiceImpl;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InstantDriverFaceCheckInTest {

    @Mock
    private AttendanceRecordRepository attendanceRepository;
    @Mock
    private EmployeeFaceProfileRepository faceProfileRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private WarehouseRepository warehouseRepository;

    @InjectMocks
    private AttendanceServiceImpl attendanceService;

    private static String createSyntheticFaceBase64(int headOffsetX, double scale, int brightnessShift, boolean mirror) throws Exception {
        int w = 160;
        int h = 160;
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        // Neutral indoor background with natural subtle gradient
        g.setPaint(new GradientPaint(0, 0, new Color(190, 196, 205), w, h, new Color(135, 142, 152)));
        g.fillRect(0, 0, w, h);

        int cx = (w / 2) + headOffsetX;
        int cy = (h / 2) - 4;
        int faceW = (int) Math.round(74 * scale);
        int faceH = (int) Math.round(92 * scale);

        // Hair top
        g.setColor(new Color(42, 34, 30));
        g.fillOval(cx - faceW / 2 - 4, cy - faceH / 2 - 6, faceW + 8, faceH / 2 + 16);

        // Skin face oval
        int r = Math.min(230, Math.max(90, 204 + brightnessShift));
        int gr = Math.min(210, Math.max(70, 162 + brightnessShift));
        int b = Math.min(195, Math.max(60, 138 + brightnessShift));
        g.setColor(new Color(r, gr, b));
        g.fillOval(cx - faceW / 2, cy - faceH / 2, faceW, faceH);

        // Eyes & eyebrows & nose & mouth for genuine structural contrast
        g.setColor(new Color(48, 36, 30));
        int eyeY = cy - (int) (10 * scale);
        int eyeOffset = (int) (15 * scale);
        g.fillOval(cx - eyeOffset - 5, eyeY, 10, 6);
        g.fillOval(cx + eyeOffset - 5, eyeY, 10, 6);
        g.setColor(new Color(145, 95, 82));
        g.fillRect(cx - 3, cy - 2, 6, (int) (16 * scale));
        g.setColor(new Color(150, 72, 72));
        g.fillOval(cx - (int) (12 * scale), cy + (int) (20 * scale), (int) (24 * scale), 7);
        g.dispose();

        if (mirror) {
            BufferedImage flipped = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
            Graphics2D fg = flipped.createGraphics();
            fg.drawImage(img, w, 0, 0, h, 0, 0, w, h, null);
            fg.dispose();
            img = flipped;
        }

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(img, "png", baos);
        return "data:image/png;base64," + Base64.getEncoder().encodeToString(baos.toByteArray());
    }

    private User instantDriverUser(Long id) {
        Role role = Role.builder().id(9L).roleName("ROLE_INSTANT_DRIVER").build();
        return User.builder()
                .id(id)
                .username("0901234567")
                .fullName("Nguyễn Văn Tài")
                .roles(Set.of(role))
                .build();
    }

    @Test
    @DisplayName("Check-in eKYC khuôn mặt thành công (kể cả camera trước lật gương) mà không cần bưu cục")
    void instantDriverCheckIn_LiveEkycWithMirror_SucceedsWithoutWarehouse() throws Exception {
        String baseline = createSyntheticFaceBase64(0, 1.0, 0, false);
        String frame0 = createSyntheticFaceBase64(0, 1.0, 6, true);
        String frame1 = createSyntheticFaceBase64(-10, 1.0, 5, true);
        String frame2 = createSyntheticFaceBase64(10, 1.08, 4, true);

        LivenessChallengeResponse challenge = attendanceService.issueLivenessChallenge(101L);

        when(userRepository.findById(101L)).thenReturn(Optional.of(instantDriverUser(101L)));
        when(attendanceRepository.findByUserIdAndWorkDate(eq(101L), any(LocalDate.class)))
                .thenReturn(Optional.empty());
        when(faceProfileRepository.findByUserId(101L)).thenReturn(Optional.of(
                EmployeeFaceProfile.builder().userId(101L).facePhotoUrl(baseline).build()
        ));
        when(attendanceRepository.save(any(AttendanceRecord.class))).thenAnswer(inv -> inv.getArgument(0));

        CheckInRequest req = new CheckInRequest();
        req.setLat(20.9763);
        req.setLng(105.7629);
        req.setPhotoBase64(frame0);
        req.setLivenessChallengeId(challenge.getChallengeId());
        req.setLivenessFrames(List.of(frame0, frame1, frame2));

        AttendanceResponse res = attendanceService.instantDriverCheckIn(req, 101L);

        assertNotNull(res);
        assertNull(res.getWarehouseId());
        assertTrue(Boolean.TRUE.equals(res.getIsFaceMatched()));
        assertEquals("CHECKED_IN", res.getStatus());
        verify(attendanceRepository, times(1)).save(any(AttendanceRecord.class));
    }

    @Test
    @DisplayName("Check-in Shopee 2 bước thành công ngay cả khi góc khung hình lệch nhẹ")
    void instantDriverCheckIn_ShopeeTwoStepShiftedFraming_Succeeds() throws Exception {
        String baseline = createSyntheticFaceBase64(0, 1.0, 0, false);
        String frame0 = createSyntheticFaceBase64(6, 1.08, 8, true);
        String frame1 = createSyntheticFaceBase64(-10, 1.05, 6, true);

        LivenessChallengeResponse challenge = attendanceService.issueLivenessChallenge(105L);
        assertEquals(2, challenge.getSteps().size());

        when(userRepository.findById(105L)).thenReturn(Optional.of(instantDriverUser(105L)));
        when(attendanceRepository.findByUserIdAndWorkDate(eq(105L), any(LocalDate.class)))
                .thenReturn(Optional.empty());
        when(faceProfileRepository.findByUserId(105L)).thenReturn(Optional.of(
                EmployeeFaceProfile.builder().userId(105L).facePhotoUrl(baseline).build()
        ));
        when(attendanceRepository.save(any(AttendanceRecord.class))).thenAnswer(inv -> inv.getArgument(0));

        CheckInRequest req = new CheckInRequest();
        req.setLat(20.9763);
        req.setLng(105.7629);
        req.setPhotoBase64(frame0);
        req.setLivenessChallengeId(challenge.getChallengeId());
        req.setLivenessFrames(List.of(frame0, frame1));

        AttendanceResponse res = attendanceService.instantDriverCheckIn(req, 105L);
        assertNotNull(res);
        assertTrue(Boolean.TRUE.equals(res.getIsFaceMatched()));
        assertEquals("CHECKED_IN", res.getStatus());
    }

    @Test
    @DisplayName("Check-in khuôn mặt trong điều kiện hơi thiếu sáng vẫn khớp chính chủ nhờ bù sáng Gamma")
    void instantDriverCheckIn_DimLowLightCondition_MatchesBaselineFace() throws Exception {
        String baseline = createSyntheticFaceBase64(0, 1.0, 10, false);
        String dimFrame0 = createSyntheticFaceBase64(2, 1.02, -108, true);
        String dimFrame1 = createSyntheticFaceBase64(-10, 1.02, -105, true);

        LivenessChallengeResponse challenge = attendanceService.issueLivenessChallenge(106L);

        when(userRepository.findById(106L)).thenReturn(Optional.of(instantDriverUser(106L)));
        when(attendanceRepository.findByUserIdAndWorkDate(eq(106L), any(LocalDate.class)))
                .thenReturn(Optional.empty());
        when(faceProfileRepository.findByUserId(106L)).thenReturn(Optional.of(
                EmployeeFaceProfile.builder().userId(106L).facePhotoUrl(baseline).build()
        ));
        when(attendanceRepository.save(any(AttendanceRecord.class))).thenAnswer(inv -> inv.getArgument(0));

        CheckInRequest req = new CheckInRequest();
        req.setLat(20.9763);
        req.setLng(105.7629);
        req.setPhotoBase64(dimFrame0);
        req.setLivenessChallengeId(challenge.getChallengeId());
        req.setLivenessFrames(List.of(dimFrame0, dimFrame1));

        AttendanceResponse res = attendanceService.instantDriverCheckIn(req, 106L);
        assertNotNull(res);
        assertTrue(Boolean.TRUE.equals(res.getIsFaceMatched()));
        assertEquals("CHECKED_IN", res.getStatus());
    }

    @Test
    @DisplayName("Từ chối Check-in nếu gửi ảnh đơn lẻ không qua thử thách eKYC 3 bước")
    void instantDriverCheckIn_SingleStaticPhotoWithoutLiveness_ThrowsBadRequest() throws Exception {
        String img = createSyntheticFaceBase64(0, 1.0, 0, false);
        when(userRepository.findById(101L)).thenReturn(Optional.of(instantDriverUser(101L)));
        when(attendanceRepository.findByUserIdAndWorkDate(eq(101L), any(LocalDate.class)))
                .thenReturn(Optional.empty());
        when(faceProfileRepository.findByUserId(101L)).thenReturn(Optional.of(
                EmployeeFaceProfile.builder().userId(101L).facePhotoUrl(img).build()
        ));

        CheckInRequest req = new CheckInRequest();
        req.setLat(20.9763);
        req.setLng(105.7629);
        req.setPhotoBase64(img);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> attendanceService.instantDriverCheckIn(req, 101L));
        assertTrue(ex.getReason().contains("eKYC"));
        verify(attendanceRepository, never()).save(any());
    }

    @Test
    @DisplayName("Từ chối Check-in khi giữ ảnh tĩnh / ảnh cũ trước camera (không có cử động giữa 3 bước)")
    void instantDriverCheckIn_StaticPhotoStillAcrossFrames_RejectedAsSpoof() throws Exception {
        String baseline = createSyntheticFaceBase64(0, 1.0, 0, false);
        String still0 = createSyntheticFaceBase64(0, 1.0, 2, false);
        String still1 = createSyntheticFaceBase64(0, 1.0, 4, false);
        String still2 = createSyntheticFaceBase64(0, 1.0, 6, false);

        LivenessChallengeResponse challenge = attendanceService.issueLivenessChallenge(104L);

        when(userRepository.findById(104L)).thenReturn(Optional.of(instantDriverUser(104L)));
        when(attendanceRepository.findByUserIdAndWorkDate(eq(104L), any(LocalDate.class)))
                .thenReturn(Optional.empty());
        when(faceProfileRepository.findByUserId(104L)).thenReturn(Optional.of(
                EmployeeFaceProfile.builder().userId(104L).facePhotoUrl(baseline).build()
        ));

        CheckInRequest req = new CheckInRequest();
        req.setLat(20.9763);
        req.setLng(105.7629);
        req.setPhotoBase64(still0);
        req.setLivenessChallengeId(challenge.getChallengeId());
        req.setLivenessFrames(List.of(still0, still1, still2));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> attendanceService.instantDriverCheckIn(req, 104L));
        assertTrue(ex.getReason().contains("đứng yên") || ex.getReason().contains("quay mặt"));
        verify(attendanceRepository, never()).save(any());
    }

    @Test
    @DisplayName("Từ chối Check-in khi tài xế chưa được Admin đăng ký ảnh FaceID mẫu")
    void instantDriverCheckIn_MissingFaceProfile_ThrowsBadRequest() throws Exception {
        String img = createSyntheticFaceBase64(0, 1.0, 0, false);
        when(userRepository.findById(102L)).thenReturn(Optional.of(instantDriverUser(102L)));
        when(attendanceRepository.findByUserIdAndWorkDate(eq(102L), any(LocalDate.class)))
                .thenReturn(Optional.empty());
        when(faceProfileRepository.findByUserId(102L)).thenReturn(Optional.empty());

        CheckInRequest req = new CheckInRequest();
        req.setLat(20.9763);
        req.setLng(105.7629);
        req.setPhotoBase64(img);

        assertThrows(ResponseStatusException.class, () -> attendanceService.instantDriverCheckIn(req, 102L));
        verify(attendanceRepository, never()).save(any());
    }

    @Test
    @DisplayName("Bắt buộc xác thực lại khuôn mặt mỗi lần bật nhận đơn dù đã check-in trước đó trong ngày")
    void instantDriverCheckIn_RepeatedSameDay_StillVerifiesFaceAndRejectsMismatch() throws Exception {
        String sampleFace = createSyntheticFaceBase64(0, 1.0, 0, false);

        BufferedImage diffImg = new BufferedImage(160, 160, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = diffImg.createGraphics();
        g.setColor(new Color(45, 50, 60));
        g.fillRect(0, 0, 160, 160);
        g.setColor(new Color(220, 210, 190));
        g.fillRect(20, 20, 50, 110);
        g.dispose();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(diffImg, "png", baos);
        String different0 = "data:image/png;base64," + Base64.getEncoder().encodeToString(baos.toByteArray());
        String different1 = createSyntheticFaceBase64(-10, 1.0, -25, false);
        String different2 = createSyntheticFaceBase64(10, 1.1, -25, false);

        LivenessChallengeResponse challenge = attendanceService.issueLivenessChallenge(103L);

        AttendanceRecord earlierRecord = AttendanceRecord.builder()
                .id(50L)
                .userId(103L)
                .workDate(LocalDate.now())
                .checkInTime(java.time.LocalDateTime.now().minusHours(2))
                .status("CHECKED_IN")
                .build();

        when(userRepository.findById(103L)).thenReturn(Optional.of(instantDriverUser(103L)));
        when(attendanceRepository.findByUserIdAndWorkDate(eq(103L), any(LocalDate.class)))
                .thenReturn(Optional.of(earlierRecord));
        when(faceProfileRepository.findByUserId(103L)).thenReturn(Optional.of(
                EmployeeFaceProfile.builder().userId(103L).facePhotoUrl(sampleFace).build()
        ));

        CheckInRequest req = new CheckInRequest();
        req.setLat(20.9763);
        req.setLng(105.7629);
        req.setPhotoBase64(different0);
        req.setLivenessChallengeId(challenge.getChallengeId());
        req.setLivenessFrames(List.of(different0, different1, different2));

        assertThrows(ResponseStatusException.class, () -> attendanceService.instantDriverCheckIn(req, 103L));
        verify(attendanceRepository, never()).save(any());
    }
}
