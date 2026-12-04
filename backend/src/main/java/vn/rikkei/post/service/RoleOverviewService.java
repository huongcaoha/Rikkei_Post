package vn.rikkei.post.service;

import vn.rikkei.post.dto.dashboard.RoleOverviewResponse;
import vn.rikkei.post.security.CustomUserDetails;

import java.time.LocalDate;

public interface RoleOverviewService {
    RoleOverviewResponse getOverview(CustomUserDetails currentUser, LocalDate startDate, LocalDate endDate);
}
