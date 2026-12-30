package vn.rikkei.post.service;

import vn.rikkei.post.dto.complaint.ComplaintCopilotSuggestionResponse;

public interface ComplaintCopilotService {

    ComplaintCopilotSuggestionResponse analyzeComplaint(Long complaintId);
}
