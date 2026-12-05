package withoutc.chongchong.notification.repository;

import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Types;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.BatchPreparedStatementSetter;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;
import withoutc.chongchong.notification.entity.DeliveryStatus;
import withoutc.chongchong.notification.entity.Notification;

// IDENTITY 키라 Hibernate가 INSERT를 묶지 못해서, 알림과 발송 작업은 JDBC 배치로 한 번에 넣는다.
@Repository
@RequiredArgsConstructor
public class NotificationBulkRepository {

    private static final String INSERT_NOTIFICATION_SQL = """
            INSERT INTO notifications (
                recipient_id, recipient_member_id, comment_id, title, body, type,
                resource_id, resource_type, deep_link, is_read, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """;

    private static final String INSERT_DELIVERY_SQL = """
            INSERT INTO notification_deliveries (
                notification_id, web_push_subscription_id, status, attempt_count, created_at, updated_at
            )
            VALUES (?, ?, ?, 0, ?, ?)
            """;

    private final JdbcTemplate jdbcTemplate;

    // 넘긴 순서대로 생성된 알림 id를 돌려준다.
    public List<Long> insertNotifications(List<Notification> notifications, LocalDateTime now) {
        if (notifications.isEmpty()) {
            return List.of();
        }
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.batchUpdate(
                connection -> connection.prepareStatement(INSERT_NOTIFICATION_SQL, new String[]{"id"}),
                new BatchPreparedStatementSetter() {
                    @Override
                    public void setValues(PreparedStatement statement, int index) throws SQLException {
                        bindNotification(statement, notifications.get(index), now);
                    }

                    @Override
                    public int getBatchSize() {
                        return notifications.size();
                    }
                },
                keyHolder
        );
        List<Map<String, Object>> keys = keyHolder.getKeyList();
        if (keys.size() != notifications.size()) {
            throw new IllegalStateException("생성된 알림 id 수가 요청한 알림 수와 다릅니다.");
        }
        return keys.stream()
                .map(key -> ((Number) key.values().iterator().next()).longValue())
                .toList();
    }

    public void insertDeliveries(List<DeliveryRow> deliveries, LocalDateTime now) {
        if (deliveries.isEmpty()) {
            return;
        }
        jdbcTemplate.batchUpdate(INSERT_DELIVERY_SQL, new BatchPreparedStatementSetter() {
            @Override
            public void setValues(PreparedStatement statement, int index) throws SQLException {
                DeliveryRow delivery = deliveries.get(index);
                statement.setLong(1, delivery.notificationId());
                statement.setLong(2, delivery.subscriptionId());
                statement.setString(3, DeliveryStatus.PENDING.name());
                statement.setObject(4, now);
                statement.setObject(5, now);
            }

            @Override
            public int getBatchSize() {
                return deliveries.size();
            }
        });
    }

    private void bindNotification(PreparedStatement statement, Notification notification, LocalDateTime now)
            throws SQLException {
        statement.setLong(1, notification.getRecipient().getId());
        setNullableLong(statement, 2,
                notification.getRecipientMember() == null ? null : notification.getRecipientMember().getId());
        setNullableLong(statement, 3, notification.getComment() == null ? null : notification.getComment().getId());
        statement.setString(4, notification.getTitle());
        statement.setString(5, notification.getBody());
        statement.setString(6, notification.getType().name());
        statement.setLong(7, notification.getResourceId());
        statement.setString(8, notification.getResourceType().name());
        statement.setString(9, notification.getDeepLink());
        statement.setBoolean(10, notification.isRead());
        statement.setObject(11, now);
        statement.setObject(12, now);
    }

    private void setNullableLong(PreparedStatement statement, int index, Long value) throws SQLException {
        if (value == null) {
            statement.setNull(index, Types.BIGINT);
            return;
        }
        statement.setLong(index, value);
    }

    public record DeliveryRow(Long notificationId, Long subscriptionId) {
    }
}
