package vn.rikkei.post.service;

import org.springframework.web.multipart.MultipartFile;
import vn.rikkei.post.dto.order.OcrOrderExtractionResponse;

public interface OrderOcrService {

    OcrOrderExtractionResponse extractOrderFromImage(MultipartFile file);
}
