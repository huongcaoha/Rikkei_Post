package vn.rikkei.post.service;

import vn.rikkei.post.dto.ai.PredictEtaRequest;
import vn.rikkei.post.dto.ai.PredictEtaResponse;

public interface EtaPredictionService {

    PredictEtaResponse predictEta(PredictEtaRequest request);
}
