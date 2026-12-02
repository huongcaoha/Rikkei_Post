package vn.rikkei.post.service;

import vn.rikkei.post.entity.AiSocialLead;

import java.util.List;

public interface AiSocialOutreachService {

    List<AiSocialLead> scanAndEngageSocialLeads();

    List<AiSocialLead> scanAndEngageSocialLeads(String customTopic);

    List<AiSocialLead> getAllLeads();

    AiSocialLead markAsReplied(Long leadId);

    void deleteLead(Long leadId);

    void cleanupSimulatedLeads();
}
