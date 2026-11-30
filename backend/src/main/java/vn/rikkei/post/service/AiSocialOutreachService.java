package vn.rikkei.post.service;

import vn.rikkei.post.entity.AiSocialLead;

import java.util.List;

public interface AiSocialOutreachService {

    List<AiSocialLead> scanAndEngageSocialLeads();

    AiSocialLead manualSimulateLeadEngage(String platform, String author, String inquiryText);

    List<AiSocialLead> getAllLeads();

    void seedSampleSocialLeadsIfEmpty();
}
