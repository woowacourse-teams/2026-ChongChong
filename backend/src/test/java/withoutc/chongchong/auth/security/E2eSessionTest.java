package withoutc.chongchong.auth.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;
import withoutc.chongchong.user.repository.UserRepository;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"test", "local", "e2e"})
@Transactional
class E2eSessionTest {
    @Autowired MockMvc mvc;
    @Autowired JwtDecoder jwtDecoder;
    @Autowired UserRepository users;

    @Test
    void requiresCsrfBeforeCreatingAnAccount() throws Exception {
        long count = users.count();
        mvc.perform(post("/api/auth/e2e/session")).andExpect(status().isForbidden());
        assertThat(users.count()).isEqualTo(count);
    }

    @Test
    void createsIndependentAccountsWithRealRotatingSessions() throws Exception {
        MvcResult csrf = mvc.perform(get("/api/auth/csrf")).andReturn();
        Cookie csrfCookie = csrf.getResponse().getCookie("XSRF-TOKEN");
        String csrfToken = JsonPath.read(csrf.getResponse().getContentAsString(), "$.token");
        MvcResult first = createSession(csrfCookie, csrfToken);
        MvcResult second = createSession(csrfCookie, csrfToken);
        String firstToken = token(first);
        String secondToken = token(second);
        assertThat(jwtDecoder.decode(firstToken).getSubject())
                .isNotEqualTo(jwtDecoder.decode(secondToken).getSubject());
        mvc.perform(get("/api/users/me").header("Authorization", "Bearer " + firstToken))
                .andExpect(status().isOk());

        Cookie refresh = first.getResponse().getCookie("refresh_token");
        assertThat(refresh).isNotNull();
        assertThat(refresh.isHttpOnly()).isTrue();
        assertThat(refresh.getPath()).isEqualTo("/api/auth");
        MvcResult rotated = mvc.perform(post("/api/auth/refresh")
                        .cookie(csrfCookie, refresh).header("X-XSRF-TOKEN", csrfToken))
                .andExpect(status().isOk()).andReturn();
        assertThat(rotated.getResponse().getCookie("refresh_token").getValue())
                .isNotEqualTo(refresh.getValue());
        mvc.perform(post("/api/auth/refresh")
                        .cookie(csrfCookie, refresh).header("X-XSRF-TOKEN", csrfToken))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/refresh")
                        .cookie(csrfCookie, second.getResponse().getCookie("refresh_token"))
                        .header("X-XSRF-TOKEN", csrfToken))
                .andExpect(status().isOk());
    }

    private MvcResult createSession(Cookie cookie, String token) throws Exception {
        return mvc.perform(post("/api/auth/e2e/session")
                        .cookie(cookie).header("X-XSRF-TOKEN", token))
                .andExpect(status().isOk()).andReturn();
    }

    private String token(MvcResult result) throws Exception {
        return JsonPath.read(result.getResponse().getContentAsString(), "$.accessToken");
    }
}
