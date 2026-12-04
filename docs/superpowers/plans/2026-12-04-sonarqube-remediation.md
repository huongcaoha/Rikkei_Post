# SonarQube Remediation Plan (`Rikkei-Post` Backend)

**Goal:** Drive SonarQube Bugs (`28 -> 0`), Vulnerabilities (`9 -> 0`), Security Hotspots (`27 -> ~0`), and drastically cut Code Smells (`580`) without altering external REST/UI behavior or breaking any tests.

## Batch 1: All 28 Bugs + 9 Vulnerabilities + Security Hotspots
1. **Shared `SecureRandom` (`S2119` x9 + `S2140` x5 + `S2245` Security Hotspots):** Replace `new Random()` and `Math.random()` across `BillingServiceImpl`, `AiAutoBloggingServiceImpl`, `DispatchServiceImpl`, `MasterBagServiceImpl`, `CarrierServiceImpl`, `ShipmentManifestServiceImpl`, `ShipperServiceImpl`, `OrderServiceImpl`, `PaymentVoucherServiceImpl`, and `SupplyServiceImpl` with `private static final SecureRandom SECURE_RANDOM = new SecureRandom();`.
2. **Self-Invocation `@Transactional` (`S2229` BLOCKER):** `KnowledgeBaseServiceImpl.testQuery` -> extract `findSimilarChunksInternal(query, topK)` shared by `searchSimilarChunks` and `testQuery`.
3. **Null Dereferences (`S2259` x2):** `CloudinaryUploadService.uploadImage` (`file.getContentType()` stored once), `AttendanceServiceImpl.registerOrUpdateFaceByManager` (`manager == null` guard).
4. **InterruptedException (`S2142` x3):** `AiSocialOutreachServiceImpl` + `DatabaseDumpService` catch `InterruptedException` and call `Thread.currentThread().interrupt()`.
5. **`Files.deleteIfExists` (`S899` x5 + `S4042` x5):** `BackupServiceImpl` & `DatabaseDumpService`.
6. **Unicode Regex Flags & Grouping (`S5866` x5 + `S5850` x2 + `S5854` + `S5843` + `S5869`):** Update `PromptSecurityGuard`, `AiAutoBloggingServiceImpl`, `PostServiceImpl`, `OrderServiceImpl`, `ShipperServiceImpl`.
7. **Integer Overflow (`S2184`):** `RoleOverviewServiceImpl.java:165` (`(long) allUsers.size() - internalStaff.size()`).
8. **9 BLOCKER Hardcoded Passwords (`S6437`):** `DataInitializer.java` -> inject `@Value("${app.seed.demo-password:}")` / `application.yml` property + helper method, remove literal `"Password@123"` from Java source and logs.
9. **Security Hotspots (`S5122`, `S5332`, `S5443`, `S2755`, `S5852`):**
   - `EcommerceOpenApiController`: remove permissive `@CrossOrigin(origins = "*", ...)` (rely on `SecurityConfig` CORS).
   - `SecurityConfig`: remove cleartext `http://huongcaoha.site` origins (retain HTTPS + local dev).
   - `BackupServiceImpl`: use `Files.createTempFile(...)` instead of `File.createTempFile(...)` (`S5443`) + custom `BackupStorageException`.
   - `CloudflareR2Service` & `AiSocialOutreachServiceImpl`: enable `XMLConstants.FEATURE_SECURE_PROCESSING` and disable external entities on `DocumentBuilderFactory`.
   - `PostServiceImpl`: simplify `SCRIPT_PATTERN` regex to prevent ReDoS.

## Batch 2: Systematic Code Smell Reduction (`580` smells)
1. Fix all low-risk / structural smells: `S1128` unused imports, `S1144` dead private methods, `S1172` unused params, `S1481` unused locals, `S1854` useless assignments, `S108` empty blocks, `S1118` utility constructors, `S6213` rename `record` variables, `S6204` `.toList()`, `S3457` `%n` in `String.format`, `S112` custom domain exceptions (`R2StorageException`, `BackupOperationException`, `KnowledgeBaseProcessingException`, `ShipperOperationException`, `LlmInvocationException`), `S1948`, `S3740`, `S131`, `S1066`, `S3358`, `S2589`, `S5361`, `S5778`, `S5786`, `S3400`, `S107`.
2. Extract shared status/domain string constants (`S1192` — 272 smells) in top files (`ShipperServiceImpl`, `RoleOverviewServiceImpl`, `SupplyServiceImpl`, `DispatchServiceImpl`, `DataInitializer`, `MasterBagServiceImpl`, `OrderServiceImpl`, `PaymentVoucherServiceImpl`, etc.).
3. Refactor high-Cognitive-Complexity methods (`S3776` — 81 smells) across `PayrollServiceImpl`, `BillingServiceImpl`, `SupplyServiceImpl`, `AiSocialOutreachServiceImpl`, `KnowledgeBaseServiceImpl`, `LlmClientServiceImpl`, `PricingServiceImpl`, `RoleOverviewServiceImpl`, `SupplyAlertScheduler`, etc.

## Verification
- Run full `.\gradlew test --no-daemon --console=plain` (verify 100% pass across all 15+ suites).
- Run `.\gradlew.bat build sonar -x test "-Dsonar.projectKey=Rikkei-Post" "-Dsonar.host.url=http://localhost:9000" "-Dsonar.login=sqp_8717a2372c35fa8bc5a75b72b7b5cb573300e935"` and inspect live SonarQube dashboard counts!
