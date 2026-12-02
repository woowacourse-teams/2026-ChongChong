package withoutc.chongchong.global.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import withoutc.chongchong.file.exception.FileErrorCode;
import withoutc.chongchong.file.exception.FileException;
import withoutc.chongchong.file.service.S3FileDeleter;
import withoutc.chongchong.file.service.S3FileDeleter.DeleteResult;
import withoutc.chongchong.file.service.S3FileMetadataReader;

class S3ClientTimeoutTest {

    private static final S3ClientProperties PROPERTIES = new S3ClientProperties(
            Duration.ofSeconds(2), Duration.ofSeconds(2), Duration.ofSeconds(2), Duration.ofSeconds(5), 3);
    private static final String UPLOAD_PREFIX = "uploads/";

    private final CountDownLatch release = new CountDownLatch(1);
    private final AtomicInteger requestCount = new AtomicInteger();
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private HttpServer server;
    private S3Client s3Client;

    @AfterEach
    void tearDown() {
        release.countDown();
        if (s3Client != null) {
            s3Client.close();
        }
        server.stop(0);
        executor.shutdownNow();
    }

    @Test
    @DisplayName("S3가 응답하지 않으면 업로드 완료 조회는 재시도를 포함해 전체 제한 5초에 저장소 시간 초과로 끝난다")
    void stalledHeadObjectEndsWithinApiCallTimeout() throws IOException {
        startFakeS3(this::stall);

        long startedAt = System.nanoTime();
        FileException exception = catchThrowableOfType(
                FileException.class, () -> metadataReader().findSize(UPLOAD_PREFIX + "file"));
        Duration elapsed = Duration.ofNanos(System.nanoTime() - startedAt);

        assertThat(exception.getErrorCode()).isEqualTo(FileErrorCode.FILE_STORAGE_TIMEOUT);
        assertThat(elapsed).isBetween(Duration.ofMillis(4500), Duration.ofMillis(6500));
        assertThat(requestCount).hasValue(3);
    }

    @Test
    @DisplayName("S3가 응답하지 않으면 파일 정리 삭제도 전체 제한 5초에 끝나고 삭제 실패로 기록된다")
    void stalledDeleteObjectsEndsWithinApiCallTimeout() throws IOException {
        startFakeS3(this::stall);

        long startedAt = System.nanoTime();
        DeleteResult result = fileDeleter().delete(List.of(UPLOAD_PREFIX + "file"));
        Duration elapsed = Duration.ofNanos(System.nanoTime() - startedAt);

        assertThat(result.isDeleted(UPLOAD_PREFIX + "file")).isFalse();
        assertThat(result.errorOf(UPLOAD_PREFIX + "file")).isEqualTo("ClientError");
        assertThat(elapsed).isBetween(Duration.ofMillis(4500), Duration.ofMillis(6500));
    }

    @Test
    @DisplayName("호출 1회 제한보다 빠른 느린 응답은 재시도 없이 성공한다")
    void slowResponseWithinAttemptTimeoutSucceeds() throws IOException {
        startFakeS3(exchange -> {
            sleep(Duration.ofSeconds(1));
            respondHead(exchange, 200, 1024);
        });

        assertThat(metadataReader().findSize(UPLOAD_PREFIX + "file")).hasValue(1024);
        assertThat(requestCount).hasValue(1);
    }

    @Test
    @DisplayName("바로 오는 503은 최대 3회까지 시도한 뒤 시간 초과가 아닌 조회 실패로 끝난다")
    void serviceUnavailableRetriesUpToMaxAttempts() throws IOException {
        startFakeS3(exchange -> respondHead(exchange, 503, -1));

        FileException exception = catchThrowableOfType(
                FileException.class, () -> metadataReader().findSize(UPLOAD_PREFIX + "file"));

        assertThat(exception.getErrorCode()).isEqualTo(FileErrorCode.FILE_LOOKUP_FAILED);
        assertThat(requestCount).hasValue(3);
    }

    private void startFakeS3(Handler handler) throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(executor);
        server.createContext("/", exchange -> {
            requestCount.incrementAndGet();
            try (exchange) {
                exchange.getRequestBody().readAllBytes();
                handler.handle(exchange);
            }
        });
        server.start();
        s3Client = S3Config.applyTimeouts(S3Client.builder(), PROPERTIES)
                .region(Region.AP_NORTHEAST_2)
                .endpointOverride(URI.create("http://127.0.0.1:" + server.getAddress().getPort()))
                .forcePathStyle(true)
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("test", "test")))
                .build();
    }

    private void stall(HttpExchange exchange) {
        try {
            release.await(30, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private void respondHead(HttpExchange exchange, int status, long contentLength) throws IOException {
        if (contentLength >= 0) {
            exchange.getResponseHeaders().set("Content-Length", String.valueOf(contentLength));
        }
        byte[] body = status >= 400 ? "<Error><Code>ServiceUnavailable</Code></Error>".getBytes(StandardCharsets.UTF_8)
                : new byte[0];
        if ("HEAD".equals(exchange.getRequestMethod()) || body.length == 0) {
            exchange.sendResponseHeaders(status, -1);
            return;
        }
        exchange.sendResponseHeaders(status, body.length);
        exchange.getResponseBody().write(body);
    }

    private void sleep(Duration duration) {
        try {
            Thread.sleep(duration);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private S3FileMetadataReader metadataReader() {
        S3FileMetadataReader reader = new S3FileMetadataReader(s3Client);
        ReflectionTestUtils.setField(reader, "bucket", "test-bucket");
        return reader;
    }

    private S3FileDeleter fileDeleter() {
        S3FileDeleter deleter = new S3FileDeleter(s3Client);
        ReflectionTestUtils.setField(deleter, "bucket", "test-bucket");
        ReflectionTestUtils.setField(deleter, "uploadPrefix", UPLOAD_PREFIX);
        return deleter;
    }

    @FunctionalInterface
    private interface Handler {

        void handle(HttpExchange exchange) throws IOException;
    }
}
