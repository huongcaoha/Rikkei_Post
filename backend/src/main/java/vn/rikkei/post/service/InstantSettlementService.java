package vn.rikkei.post.service;

import vn.rikkei.post.dto.dispatch.InstantOrderCompletedEvent;

public interface InstantSettlementService {
    void settleCompletedOrder(InstantOrderCompletedEvent event);
}
