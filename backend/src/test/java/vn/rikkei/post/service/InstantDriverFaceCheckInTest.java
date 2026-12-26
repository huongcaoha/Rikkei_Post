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

    private static String createSolidImageBase64(Color color) throws Exception {
        BufferedImage img = new BufferedImage(80, 80, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        g.setColor(color);
        g.fillRect(0, 0, 80, 80);
        g.setColor(Color.WHITE);
        g.fillOval(20, 20, 40, 40);
        g.dispose();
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
    @DisplayName("Check-in khuôn mặt thành công cho Tài xế Hỏa tốc mà không cần bưu cục")
    void instantDriverCheckIn_MatchedFace_SucceedsWithoutWarehouse() throws Exception {
        String img = createSolidImageBase64(new Color(30, 80, 160));
        when(userRepository.findById(101L)).thenReturn(Optional.of(instantDriverUser(101L)));
        when(attendanceRepository.findByUserIdAndWorkDate(eq(101L), any(LocalDate.class)))
                .thenReturn(Optional.empty());
        when(faceProfileRepository.findByUserId(101L)).thenReturn(Optional.of(
                EmployeeFaceProfile.builder().userId(101L).facePhotoUrl(img).build()
        ));
        when(attendanceRepository.save(any(AttendanceRecord.class))).thenAnswer(inv -> inv.getArgument(0));

        CheckInRequest req = new CheckInRequest();
        req.setLat(21.0285);
        req.setLng(105.8542);
        req.setPhotoBase64(img);

        AttendanceResponse res = attendanceService.instantDriverCheckIn(req, 101L);

        assertNotNull(res);
        assertNull(res.getWarehouseId());
        assertTrue(Boolean.TRUE.equals(res.getIsFaceMatched()));
        assertEquals("CHECKED_IN", res.getStatus());
        verify(attendanceRepository, times(1)).save(any(AttendanceRecord.class));
    }

    @Test
    @DisplayName("Từ chối Check-in khi tài xế chưa được Admin đăng ký ảnh FaceID mẫu")
    void instantDriverCheckIn_MissingFaceProfile_ThrowsBadRequest() throws Exception {
        String img = createSolidImageBase64(new Color(30, 80, 160));
        when(userRepository.findById(102L)).thenReturn(Optional.of(instantDriverUser(102L)));
        when(attendanceRepository.findByUserIdAndWorkDate(eq(102L), any(LocalDate.class)))
                .thenReturn(Optional.empty());
        when(faceProfileRepository.findByUserId(102L)).thenReturn(Optional.empty());

        CheckInRequest req = new CheckInRequest();
        req.setLat(21.0285);
        req.setLng(105.8542);
        req.setPhotoBase64(img);

        assertThrows(ResponseStatusException.class, () -> attendanceService.instantDriverCheckIn(req, 102L));
        verify(attendanceRepository, never()).save(any());
    }

    @Test
    @DisplayName("Bắt buộc xác thực lại khuôn mặt mỗi lần bật nhận đơn dù đã check-in trước đó trong ngày")
    void instantDriverCheckIn_RepeatedSameDay_StillVerifiesFaceAndRejectsMismatch() throws Exception {
        String sampleFace = createSolidImageBase64(new Color(20, 40, 120));

        // Create an inverted dark-center / bright-checker pattern so similarity is well below threshold
        BufferedImage diffImg = new BufferedImage(80, 80, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = diffImg.createGraphics();
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, 80, 80);
        g.setColor(Color.BLACK);
        g.fillRect(20, 20, 40, 40);
        for (int y = 0; y < 80; y += 8) {
            g.fillRect(y % 16, y, 40, 4);
        }
        g.dispose();
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        ImageIO.write(diffImg, "png", baos);
        String differentFace = "data:image/png;base64," + Base64.getEncoder().encodeToString(baos.toByteArray());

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
        req.setLat(21.0285);
        req.setLng(105.8542);
        req.setPhotoBase64(differentFace);

        assertThrows(ResponseStatusException.class, () -> attendanceService.instantDriverCheckIn(req, 103L));
        verify(attendanceRepository, never()).save(any());
    }
}
