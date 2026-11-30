package vn.rikkei.post.service;

import vn.rikkei.post.entity.AiAutoBlogLog;

import java.util.List;

public interface AiAutoBloggingService {

    void runScheduledAutoBlogging();

    AiAutoBlogLog triggerManualAutoBlogging(String customOccasion);

    List<AiAutoBlogLog> getAutoBlogLogs();
}
