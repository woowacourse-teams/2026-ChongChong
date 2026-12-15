package withoutc.chongchong.e2e;

import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import withoutc.chongchong.auth.dto.AccessTokenRefreshResponse;
import withoutc.chongchong.auth.http.WebRefreshCookieWriter;
import withoutc.chongchong.auth.service.AuthTokenService;
import withoutc.chongchong.auth.token.IssuedTokenPair;
import withoutc.chongchong.user.entity.User;
import withoutc.chongchong.user.repository.UserRepository;

@RestController
@RequiredArgsConstructor
@Profile("local & e2e & !prod & !production")
public class E2eSessionController {
    private final UserRepository users;
    private final AuthTokenService tokens;
    private final WebRefreshCookieWriter cookies;

    // Never accepts an existing user ID: each test owns a newly created account.
    @PostMapping("/auth/e2e/session")
    @Transactional
    public ResponseEntity<AccessTokenRefreshResponse> create() {
        User user = users.saveAndFlush(User.create("E2E테스터", null));
        IssuedTokenPair pair = tokens.issue(user.getId());
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.SET_COOKIE,
                        cookies.issue(pair.refreshToken(), pair.refreshTokenExpiresAt()).headerValue())
                .body(AccessTokenRefreshResponse.from(pair));
    }
}
