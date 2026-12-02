package withoutc.chongchong.global.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

@ConfigurationProperties(prefix = "aws.s3.client")
public record S3ClientProperties(
        @DefaultValue("2s") Duration connectionTimeout,
        @DefaultValue("2s") Duration socketTimeout,
        @DefaultValue("2s") Duration apiCallAttemptTimeout,
        @DefaultValue("5s") Duration apiCallTimeout,
        @DefaultValue("3") int maxAttempts
) {

    public S3ClientProperties {
        requirePositive(connectionTimeout, "S3 연결 제한 시간");
        requirePositive(socketTimeout, "S3 응답 대기 제한 시간");
        requirePositive(apiCallAttemptTimeout, "S3 호출 1회 제한 시간");
        requirePositive(apiCallTimeout, "S3 호출 전체 제한 시간");
        if (apiCallAttemptTimeout.compareTo(apiCallTimeout) > 0) {
            throw new IllegalArgumentException("S3 호출 1회 제한 시간은 전체 제한 시간보다 길 수 없습니다.");
        }
        if (maxAttempts < 1) {
            throw new IllegalArgumentException("S3 호출 최대 시도 횟수는 1 이상이어야 합니다.");
        }
    }

    private static void requirePositive(Duration duration, String name) {
        // SDK는 시간 제한을 밀리초로 바꿔 쓰고 0이면 제한을 걸지 않으므로 1밀리초 미만은 거부한다.
        if (duration == null || duration.toMillis() < 1) {
            throw new IllegalArgumentException(name + "은 1밀리초 이상이어야 합니다.");
        }
    }
}
