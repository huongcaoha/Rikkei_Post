package vn.rikkei.post.config;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.client.RestTemplate;
import vn.rikkei.post.security.CustomUserDetailsService;
import vn.rikkei.post.security.JwtAuthenticationFilter;
import vn.rikkei.post.security.RateLimitingFilter;

import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthFilter;
    private final RateLimitingFilter rateLimitingFilter;
    private final CustomUserDetailsService userDetailsService;

    @Value("${app.cors.allowed-origins:}")
    private String extraAllowedOrigins = "";

    @Value("${app.public-base-url:}")
    private String publicBaseUrl = "";

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public RestTemplate restTemplate() {
        return new RestTemplate();
    }

    @Bean
    public AuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider authProvider = new DaoAuthenticationProvider();
        authProvider.setUserDetailsService(userDetailsService);
        authProvider.setPasswordEncoder(passwordEncoder());
        return authProvider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // Public endpoints
                        .requestMatchers(
                                "/api/v1/auth/**",
                                "/api/v1/posts/public/**",
                                "/api/v1/locations/**",
                                "/api/v1/orders/track/**",
                                "/api/v1/ai/chat",
                                "/api/v1/ai/predict-eta",
                                "/api/v1/shipper/payos-webhook",
                                "/api/v1/shipper/payment/callback/**",
                                "/api/v1/billing/wallet/payos/callback",
                                "/api/v1/billing/wallet/payos/webhook",
                                "/api/v1/ecommerce/open/**",
                                "/api/v1/ecommerce/webhook/**",
                                "/api/v1/internal/**",
                                "/ws-logistics/**",
                                "/actuator/health",
                                "/actuator/info",
                                "/error"
                        ).permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/pricing/instant/surge-suggestions").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/v1/pricing/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/pricing/calculate", "/api/v1/pricing/instant/quote", "/api/v1/media/upload-driver-doc", "/api/v1/media/upload-driver-doc-async").permitAll()
                        // Protected endpoints
                        .anyRequest().authenticated()
                )
                .authenticationProvider(authenticationProvider())
                .addFilterBefore(rateLimitingFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(resolveAllowedOriginPatterns());
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L); // Cache preflight OPTIONS 1 giờ giúp giảm độ trễ và giật lag trên mạng di động

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    private List<String> resolveAllowedOriginPatterns() {
        Set<String> patterns = new LinkedHashSet<>(List.of(
                "http://localhost:[*]",
                "http://127.0.0.1:[*]",
                "https://rikkei-avatar.online",
                "https://*.rikkei-avatar.online",
                "http://rikkei-avatar.online",
                "http://*.rikkei-avatar.online",
                "https://*.huongcaoha.site",
                "https://huongcaoha.site",
                "exp://*",
                "rikkeipost://*"
        ));

        if (extraAllowedOrigins != null && !extraAllowedOrigins.isBlank()) {
            for (String raw : extraAllowedOrigins.split(",")) {
                String trimmed = raw.trim().replaceAll("/+$", "");
                if (!trimmed.isEmpty()) {
                    patterns.add(trimmed);
                }
            }
        }

        if (publicBaseUrl != null && !publicBaseUrl.isBlank()) {
            try {
                URI uri = URI.create(publicBaseUrl.trim());
                if (uri.getScheme() != null && uri.getHost() != null) {
                    String origin = uri.getPort() > 0
                            ? uri.getScheme() + "://" + uri.getHost() + ":" + uri.getPort()
                            : uri.getScheme() + "://" + uri.getHost();
                    patterns.add(origin);
                }
            } catch (IllegalArgumentException ignored) {
                // Bỏ qua publicBaseUrl không hợp lệ
            }
        }

        return new ArrayList<>(patterns);
    }
}
