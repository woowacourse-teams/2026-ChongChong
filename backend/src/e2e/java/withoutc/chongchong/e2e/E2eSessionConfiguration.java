package withoutc.chongchong.e2e;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.cors.CorsConfigurationSource;
import withoutc.chongchong.auth.security.RestAccessDeniedHandler;
import withoutc.chongchong.auth.security.RestAuthenticationEntryPoint;

/** Only bootE2e includes this source set; normal builds cannot expose this endpoint. */
@Configuration
@Profile("local & e2e & !prod & !production")
public class E2eSessionConfiguration {
    @Bean
    @Order(0)
    SecurityFilterChain e2eSessionSecurity(
            HttpSecurity http,
            CsrfTokenRepository csrfTokenRepository,
            CorsConfigurationSource corsConfigurationSource,
            RestAccessDeniedHandler deniedHandler,
            RestAuthenticationEntryPoint entryPoint
    ) throws Exception {
        return http
                .securityMatcher("/api/auth/e2e/session")
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .csrf(csrf -> csrf.csrfTokenRepository(csrfTokenRepository))
                .logout(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
                .exceptionHandling(errors -> errors
                        .accessDeniedHandler(deniedHandler).authenticationEntryPoint(entryPoint))
                .build();
    }
}
