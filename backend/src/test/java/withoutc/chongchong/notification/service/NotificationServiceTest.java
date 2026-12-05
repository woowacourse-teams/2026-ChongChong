package withoutc.chongchong.notification.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Collection;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import withoutc.chongchong.assignment.entity.Assignment;
import withoutc.chongchong.assignment.entity.AssignmentSubmission;
import withoutc.chongchong.assignment.repository.AssignmentReminderRepository;
import withoutc.chongchong.assignment.repository.AssignmentRepository;
import withoutc.chongchong.assignment.repository.AssignmentSubmissionRepository;
import withoutc.chongchong.comment.entity.Comment;
import withoutc.chongchong.notice.entity.Notice;
import withoutc.chongchong.notice.repository.NoticeReminderRepository;
import withoutc.chongchong.notice.repository.NoticeRepository;
import withoutc.chongchong.notification.entity.Notification;
import withoutc.chongchong.notification.entity.NotificationType;
import withoutc.chongchong.notification.entity.ResourceType;
import withoutc.chongchong.notification.repository.NotificationBulkRepository;
import withoutc.chongchong.notification.repository.NotificationBulkRepository.DeliveryRow;
import withoutc.chongchong.notification.repository.NotificationRepository;
import withoutc.chongchong.notification.repository.WebPushSubscriptionRepository;
import withoutc.chongchong.notification.repository.projection.ActiveSubscriptionProjection;
import withoutc.chongchong.study.entity.Study;
import withoutc.chongchong.study.entity.StudyMember;
import withoutc.chongchong.study.entity.StudyMemberRole;
import withoutc.chongchong.user.entity.User;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    private static final Long NOTICE_ID = 100L;
    private static final Long ASSIGNMENT_ID = 200L;
    private static final Long USER_ID = 1L;
    private static final Long OTHER_USER_ID = 2L;
    private static final Long NOTIFICATION_ID = 300L;
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneId.of("Asia/Seoul"));
    private static final LocalDateTime NOW = LocalDateTime.now(CLOCK);

    @Mock
    private NotificationRepository notificationRepository;

    @Mock
    private NotificationBulkRepository notificationBulkRepository;

    @Mock
    private WebPushSubscriptionRepository webPushSubscriptionRepository;

    @Mock
    private NoticeReminderRepository noticeReminderRepository;

    @Mock
    private AssignmentReminderRepository assignmentReminderRepository;

    @Mock
    private AssignmentSubmissionRepository assignmentSubmissionRepository;

    @Mock
    private AssignmentRepository assignmentRepository;

    @Mock
    private NoticeRepository noticeRepository;

    private NotificationService notificationService;

    @Test
    @DisplayName("공지 댓글은 작성자를 제외하고 사용자별 한 번 알림과 활성 구독 Delivery를 만든다")
    void createNoticeCommentNotifications() {
        Study study = Study.create("자바 스터디", "설명", false);
        ReflectionTestUtils.setField(study, "id", 5L);
        User authorUser = User.create("작성자", null);
        ReflectionTestUtils.setField(authorUser, "id", USER_ID);
        User leaderUser = User.create("리더", null);
        ReflectionTestUtils.setField(leaderUser, "id", OTHER_USER_ID);
        StudyMember author = StudyMember.create(study, authorUser, "작성자", null, StudyMemberRole.MEMBER);
        StudyMember leader = StudyMember.create(study, leaderUser, "리더", null, StudyMemberRole.LEADER);
        Notice notice = Notice.create(study, "원문 제목", "내용");
        ReflectionTestUtils.setField(notice, "id", NOTICE_ID);
        Comment comment = Comment.create(ResourceType.NOTICE, NOTICE_ID, author, "댓글 본문");
        ReflectionTestUtils.setField(comment, "id", 42L);
        when(notificationBulkRepository.insertNotifications(anyList(), eq(NOW))).thenReturn(List.of(NOTIFICATION_ID));
        when(webPushSubscriptionRepository.findActiveSubscriptionIdsByUserIdIn(any()))
                .thenReturn(List.of(new ActiveSubscriptionProjection(7L, OTHER_USER_ID)));

        notificationService.createCommentCreatedEventNotifications(comment, notice.getStudy(), author,
                List.of(author, leader, leader));

        List<Notification> saved = captureSavedNotifications();
        assertThat(saved).hasSize(1);
        Notification notification = saved.getFirst();
        assertThat(notification.getTitle()).isEqualTo("[자바 스터디] 새 댓글");
        assertThat(notification.getBody()).isEqualTo("작성자 스터디원이 댓글을 달았어요");
        assertThat(notification.getDeepLink()).isEqualTo("/studies/5/notices/100?focusCommentId=42");
        assertThat(notification.getComment()).isSameAs(comment);
        assertThat(notification.getRecipientMember()).isSameAs(leader);
        assertThat(notification.getResourceType()).isEqualTo(ResourceType.NOTICE);
        assertThat(notification.getResourceId()).isEqualTo(NOTICE_ID);
        assertThat(captureSavedDeliveries()).containsExactly(new DeliveryRow(NOTIFICATION_ID, 7L));
        assertThat(captureSubscriptionLookupUserIds()).containsExactly(OTHER_USER_ID);
    }

    @SuppressWarnings("unchecked")
    private List<Notification> captureSavedNotifications() {
        ArgumentCaptor<List<Notification>> captor = ArgumentCaptor.forClass(List.class);
        verify(notificationBulkRepository).insertNotifications(captor.capture(), eq(NOW));
        return captor.getValue();
    }

    @SuppressWarnings("unchecked")
    private List<DeliveryRow> captureSavedDeliveries() {
        ArgumentCaptor<List<DeliveryRow>> captor = ArgumentCaptor.forClass(List.class);
        verify(notificationBulkRepository).insertDeliveries(captor.capture(), eq(NOW));
        return captor.getValue();
    }

    @SuppressWarnings("unchecked")
    private Collection<Long> captureSubscriptionLookupUserIds() {
        ArgumentCaptor<Collection<Long>> captor = ArgumentCaptor.forClass(Collection.class);
        verify(webPushSubscriptionRepository).findActiveSubscriptionIdsByUserIdIn(captor.capture());
        return captor.getValue();
    }

    @BeforeEach
    void setUp() {
        notificationService = new NotificationService(
                notificationRepository,
                notificationBulkRepository,
                webPushSubscriptionRepository,
                noticeReminderRepository,
                noticeRepository,
                assignmentSubmissionRepository,
                assignmentReminderRepository,
                assignmentRepository,
                CLOCK
        );
    }

    @Test
    @DisplayName("현재 사용자의 알림을 읽음 처리한다")
    void readNotification() {
        User recipient = mock(User.class);
        Notification notification = Notification.create(
                recipient,
                "[스터디] 새 공지",
                "공지 내용",
                NotificationType.NEW,
                NOTICE_ID,
                ResourceType.NOTICE,
                "/studies/1/notices/100"
        );
        when(notificationRepository.getByIdAndRecipientIdOrElseThrow(NOTIFICATION_ID, USER_ID))
                .thenReturn(notification);

        notificationService.readNotification(USER_ID, NOTIFICATION_ID);

        assertThat(notification.isRead()).isTrue();
        verify(notificationRepository).getByIdAndRecipientIdOrElseThrow(NOTIFICATION_ID, USER_ID);
    }

    @Test
    @DisplayName("과제 생성자는 과제 생성 알림과 Web Push 발송 대상에서 제외한다")
    void excludeAssignmentCreatorFromCreatedEventNotifications() {
        Assignment assignment = mock(Assignment.class);
        Study study = mock(Study.class);
        StudyMember creator = mock(StudyMember.class);
        StudyMember recipient = mock(StudyMember.class);
        User creatorUser = mock(User.class);
        User recipientUser = mock(User.class);
        when(assignment.getId()).thenReturn(ASSIGNMENT_ID);
        when(assignment.getStudy()).thenReturn(study);
        when(assignment.getTitle()).thenReturn("과제 제목");
        when(study.getId()).thenReturn(1L);
        when(study.getName()).thenReturn("스터디");
        when(assignmentRepository.getByIdOrThrow(ASSIGNMENT_ID)).thenReturn(assignment);
        when(creator.getUser()).thenReturn(creatorUser);
        when(creatorUser.getId()).thenReturn(USER_ID);
        when(recipient.getUser()).thenReturn(recipientUser);
        when(recipientUser.getId()).thenReturn(OTHER_USER_ID);
        when(notificationBulkRepository.insertNotifications(anyList(), eq(NOW))).thenReturn(List.of(NOTIFICATION_ID));
        when(webPushSubscriptionRepository.findActiveSubscriptionIdsByUserIdIn(any()))
                .thenReturn(List.of(new ActiveSubscriptionProjection(7L, OTHER_USER_ID)));

        notificationService.createAssignmentCreatedEventNotifications(
                assignment, List.of(creator, recipient), USER_ID
        );

        List<Notification> saved = captureSavedNotifications();
        assertThat(saved).extracting(Notification::getRecipient).containsExactly(recipientUser);
        assertThat(captureSavedDeliveries()).containsExactly(new DeliveryRow(NOTIFICATION_ID, 7L));
        assertThat(captureSubscriptionLookupUserIds()).containsExactly(OTHER_USER_ID);
    }

    @Test
    @DisplayName("과제 제출 알림은 Notification을 저장한다")
    void createAssignmentSubmissionSubmittedEventNotifications() {
        AssignmentSubmission submission = mock(AssignmentSubmission.class);
        Assignment assignment = mock(Assignment.class);
        Study study = mock(Study.class);
        StudyMember recipient = mock(StudyMember.class);
        StudyMember submitter = mock(StudyMember.class);
        User recipientUser = mock(User.class);
        when(submission.getAssignment()).thenReturn(assignment);
        when(submission.getId()).thenReturn(300L);
        when(assignment.getStudy()).thenReturn(study);
        when(assignment.getId()).thenReturn(ASSIGNMENT_ID);
        when(study.getId()).thenReturn(1L);
        when(study.getName()).thenReturn("스터디");
        when(submission.getMember()).thenReturn(submitter);
        when(submitter.getName()).thenReturn("제출자");
        when(recipient.getUser()).thenReturn(recipientUser);
        when(recipientUser.getId()).thenReturn(USER_ID);
        when(assignmentSubmissionRepository.getByIdOrThrow(300L)).thenReturn(submission);
        when(notificationBulkRepository.insertNotifications(anyList(), eq(NOW))).thenReturn(List.of(NOTIFICATION_ID));

        notificationService.createAssignmentSubmissionSubmittedEventNotifications(submission, List.of(recipient));

        Notification notification = captureSavedNotifications().getFirst();
        assertThat(notification.getType()).isEqualTo(NotificationType.NEW);
        assertThat(notification.getBody()).isEqualTo("제출자 스터디원이 과제를 제출했어요");
        assertThat(notification.getDeepLink()).isEqualTo("/studies/1/assignments/200/submissions/300");

        assertThat(captureSubscriptionLookupUserIds()).containsExactly(USER_ID);
    }

    @Test
    @DisplayName("사용자의 활성 Web Push 구독마다 Delivery를 생성하고 Notification보다 나중에 저장한다")
    void createDeliveryForEachActiveWebPushSubscription() {
        AssignmentSubmission submission = mock(AssignmentSubmission.class);
        Assignment assignment = mock(Assignment.class);
        Study study = mock(Study.class);
        StudyMember recipient = mock(StudyMember.class);
        StudyMember submitter = mock(StudyMember.class);
        User recipientUser = mock(User.class);
        when(submission.getAssignment()).thenReturn(assignment);
        when(submission.getId()).thenReturn(300L);
        when(assignment.getStudy()).thenReturn(study);
        when(assignment.getId()).thenReturn(ASSIGNMENT_ID);
        when(study.getId()).thenReturn(1L);
        when(study.getName()).thenReturn("스터디");
        when(submission.getMember()).thenReturn(submitter);
        when(submitter.getName()).thenReturn("제출자");
        when(recipient.getUser()).thenReturn(recipientUser);
        when(recipientUser.getId()).thenReturn(USER_ID);
        when(assignmentSubmissionRepository.getByIdOrThrow(300L)).thenReturn(submission);
        when(notificationBulkRepository.insertNotifications(anyList(), eq(NOW))).thenReturn(List.of(NOTIFICATION_ID));
        when(webPushSubscriptionRepository.findActiveSubscriptionIdsByUserIdIn(any())).thenReturn(List.of(
                new ActiveSubscriptionProjection(11L, USER_ID),
                new ActiveSubscriptionProjection(12L, USER_ID)
        ));

        notificationService.createAssignmentSubmissionSubmittedEventNotifications(submission, List.of(recipient));

        assertThat(captureSavedNotifications()).hasSize(1);
        assertThat(captureSavedDeliveries()).containsExactlyInAnyOrder(
                new DeliveryRow(NOTIFICATION_ID, 11L),
                new DeliveryRow(NOTIFICATION_ID, 12L)
        );

        org.mockito.InOrder inOrder = org.mockito.Mockito.inOrder(notificationBulkRepository);
        inOrder.verify(notificationBulkRepository).insertNotifications(anyList(), eq(NOW));
        inOrder.verify(notificationBulkRepository).insertDeliveries(anyList(), eq(NOW));
    }

    @Test
    @DisplayName("활성 Web Push 구독이 없으면 Notification만 저장한다")
    void saveNotificationWithoutDeliveryWhenNoActiveSubscription() {
        Notice notice = mock(Notice.class);
        Study study = mock(Study.class);
        StudyMember recipient = mock(StudyMember.class);
        User recipientUser = mock(User.class);
        when(notice.getStudy()).thenReturn(study);
        when(notice.getId()).thenReturn(NOTICE_ID);
        when(notice.getTitle()).thenReturn("공지 제목");
        when(study.getId()).thenReturn(1L);
        when(study.getName()).thenReturn("스터디");
        when(recipient.getUser()).thenReturn(recipientUser);
        when(recipientUser.getId()).thenReturn(USER_ID);
        when(noticeRepository.getByIdOrThrow(NOTICE_ID)).thenReturn(notice);
        when(notificationBulkRepository.insertNotifications(anyList(), eq(NOW))).thenReturn(List.of(NOTIFICATION_ID));
        when(webPushSubscriptionRepository.findActiveSubscriptionIdsByUserIdIn(any())).thenReturn(List.of());

        notificationService.createNoticeCreatedEventNotifications(notice, List.of(recipient));

        assertThat(captureSavedNotifications()).hasSize(1);
        assertThat(captureSavedDeliveries()).isEmpty();
        assertThat(captureSubscriptionLookupUserIds()).containsExactly(USER_ID);
    }
}
