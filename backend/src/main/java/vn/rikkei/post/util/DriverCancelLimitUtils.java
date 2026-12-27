package vn.rikkei.post.util;

import vn.rikkei.post.entity.User;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Helper áp dụng giới hạn hủy đơn trong ngày của tài xế Hỏa tốc:
 * tối đa 5 lần/ngày; lần hủy thứ 6 khóa tài khoản nhận đơn tới 00:00 ngày hôm sau và tự động mở lại qua ngày mới.
 */
public final class DriverCancelLimitUtils {

    public static final int MAX_DAILY_DRIVER_CANCELS = 5;
    public static final int MAX_ORDER_DRIVER_CANCELS = 5;

    private DriverCancelLimitUtils() {
    }

    public static boolean syncDailyWindowIfExpired(User driver, LocalDate today, LocalDateTime now) {
        if (driver == null) {
            return false;
        }
        boolean changed = false;
        LocalDateTime lockedUntil = driver.getDriverCancelLockedUntil();
        if (lockedUntil != null && !now.isBefore(lockedUntil)) {
            driver.setDriverCancelLockedUntil(null);
            driver.setDriverDailyCancelCount(0);
            driver.setDriverCancelDate(today);
            changed = true;
        } else if (driver.getDriverCancelDate() == null || !today.equals(driver.getDriverCancelDate())) {
            if (lockedUntil == null) {
                driver.setDriverDailyCancelCount(0);
                driver.setDriverCancelDate(today);
                changed = true;
            }
        }
        return changed;
    }

    public static boolean isDriverLocked(User driver, LocalDateTime now) {
        return driver != null
                && driver.getDriverCancelLockedUntil() != null
                && now.isBefore(driver.getDriverCancelLockedUntil());
    }

    public static int getEffectiveDailyCancelCount(User driver, LocalDate today, LocalDateTime now) {
        if (driver == null) {
            return 0;
        }
        if (driver.getDriverCancelLockedUntil() != null && !now.isBefore(driver.getDriverCancelLockedUntil())) {
            return 0;
        }
        if (driver.getDriverCancelDate() != null && !today.equals(driver.getDriverCancelDate())) {
            return isDriverLocked(driver, now) && driver.getDriverDailyCancelCount() != null
                    ? driver.getDriverDailyCancelCount()
                    : 0;
        }
        return driver.getDriverDailyCancelCount() != null ? driver.getDriverDailyCancelCount() : 0;
    }

    public static boolean recordCancellation(User driver, LocalDate today, LocalDateTime now) {
        syncDailyWindowIfExpired(driver, today, now);
        int current = driver.getDriverDailyCancelCount() != null ? driver.getDriverDailyCancelCount() : 0;
        int next = current + 1;
        driver.setDriverDailyCancelCount(next);
        driver.setDriverCancelDate(today);
        if (next > MAX_DAILY_DRIVER_CANCELS) {
            driver.setDriverCancelLockedUntil(today.plusDays(1).atStartOfDay());
            return true;
        }
        return false;
    }
}
