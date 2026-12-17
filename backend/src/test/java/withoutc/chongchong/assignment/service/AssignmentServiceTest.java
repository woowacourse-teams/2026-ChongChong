package withoutc.chongchong.assignment.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.util.ReflectionTestUtils;
import withoutc.chongchong.assignment.controller.dto.AssignmentCreateRequest;
import withoutc.chongchong.assignment.controller.dto.AssignmentCreateResponse;
import withoutc.chongchong.assignment.controller.dto.AssignmentListResponse;
import withoutc.chongchong.assignment.controller.dto.AssignmentSubmissionStatusResponse;
import withoutc.chongchong.assignment.controller.dto.AssignmentSummaryResponse;
import withoutc.chongchong.assignment.controller.dto.AssignmentUpdateRequest;
import withoutc.chongchong.assignment.entity.Assignment;
import withoutc.chongchong.assignment.entity.AssignmentSort;
import withoutc.chongchong.assignment.entity.AssignmentSubmission;
import withoutc.chongchong.assignment.entity.SubmissionStatus;
import withoutc.chongchong.assignment.entity.SubmissionTarget;
import withoutc.chongchong.assignment.entity.SubmissionVisibility;
import withoutc.chongchong.assignment.exception.AssignmentErrorCode;
import withoutc.chongchong.assignment.exception.AssignmentException;
import withoutc.chongchong.assignment.policy.AssignmentAccessPolicy;
import withoutc.chongchong.assignment.repository.AssignmentRepository;
import withoutc.chongchong.assignment.repository.AssignmentSubmissionRepository;
import withoutc.chongchong.assignment.repository.projection.AssignmentProgressProjection;
import withoutc.chongchong.assignment.repository.projection.AssignmentSubmitterStatusProjection;
import withoutc.chongchong.assignment.support.AssignmentTestFixture;
import withoutc.chongchong.auth.exception.AuthErrorCode;
import withoutc.chongchong.auth.exception.AuthException;
import withoutc.chongchong.comment.repository.CommentRepository;
import withoutc.chongchong.file.service.FileUrlGenerator;
import withoutc.chongchong.notification.service.NotificationService;
import withoutc.chongchong.study.entity.Study;
import withoutc.chongchong.study.entity.StudyMember;
import withoutc.chongchong.study.exception.StudyMemberErrorCode;
import withoutc.chongchong.study.exception.StudyMemberException;
import withoutc.chongchong.study.repository.StudyMemberRepository;
import withoutc.chongchong.study.repository.StudyRepository;
import withoutc.chongchong.study.repository.projection.StudyMemberIdentityProjection;
import withoutc.chongchong.study.service.StudyMemberUserLocker;
import withoutc.chongchong.user.repository.UserRepository;
import withoutc.chongchong.user.entity.User;
import withoutc.chongchong.user.service.UserProfileImageUrlResolver;

@ExtendWith(MockitoExtension.class)
class AssignmentServiceTest {

    private static final Long USER_ID = 1L;
    private static final Long STUDY_ID = 10L;
    private static final Long ASSIGNMENT_ID = 100L;
    private static final Long MEMBER_ID = 20L;
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 8, 20, 10, 0);

    @Mock
    private UserRepository userRepository;

    @Mock
    private CommentRepository commentRepository;

    @Mock
    private StudyMemberRepository studyMemberRepository;

    @Mock
    private AssignmentRepository assignmentRepository;

    @Mock
    private AssignmentSubmissionRepository assignmentSubmissionRepository;

    @Mock
    private StudyRepository studyRepository;

    @Mock
    private NotificationService notificationService;

    @Mock
    private AssignmentAccessPolicy assignmentAccessPolicy;

    @Mock
    private UserProfileImageUrlResolver profileImageUrlResolver;

    private AssignmentService assignmentService;

    @BeforeEach
    void setUp() {
        ZoneId zoneId = ZoneId.of("Asia/Seoul");
        Clock clock = Clock.fixed(Instant.parse("2026-08-20T01:00:00Z"), zoneId);
        assignmentService = new AssignmentService(
                assignmentRepository,
                assignmentSubmissionRepository,
                studyMemberRepository,
                studyRepository,
                notificationService,
                mock(AssignmentAttachmentService.class),
                new AssignmentAttachmentResponseAssembler(mock(FileUrlGenerator.class)),
                new StudyMemberUserLocker(studyMemberRepository, userRepository),
                commentRepository,
                clock,
                assignmentAccessPolicy,
                profileImageUrlResolver
        );
    }

    @Test
    @DisplayName("리더가 과제를 생성하면 리더를 제외한 스터디원에게 제출 정보를 만들고 리마인더를 등록한다")
    void createAssignmentAsLeaderTest() {
        Study study = mock(Study.class);
        StudyMember leader = mock(StudyMember.class);
        StudyMember member = mock(StudyMember.class);
        LocalDateTime closeAt = NOW.plusDays(7);
        LocalDateTime remindAt = NOW.plusDays(1);
        AssignmentCreateRequest request = new AssignmentCreateRequest(
                "과제 제목", "과제 내용", "링크 제출", SubmissionTarget.MEMBERS_ONLY,
                SubmissionVisibility.LEADER_ONLY, closeAt, List.of(remindAt)
        );
        ArgumentCaptor<Assignment> assignmentCaptor = ArgumentCaptor.forClass(Assignment.class);
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(leader);
        when(leader.isLeader()).thenReturn(true);
        when(studyRepository.getByIdForShareOrThrow(STUDY_ID)).thenReturn(study);
        User user = mock(User.class);
        when(user.getId()).thenReturn(USER_ID);
        when(member.getUser()).thenReturn(user);
        when(studyMemberRepository.findIdentitiesByStudyId(STUDY_ID)).thenReturn(List.of(
                new StudyMemberIdentityProjection(USER_ID, USER_ID),
                new StudyMemberIdentityProjection(MEMBER_ID, USER_ID)));
        when(studyMemberRepository.findAllByStudyId(STUDY_ID)).thenReturn(List.of(leader, member));
        when(member.isLeader()).thenReturn(false);
        when(member.getId()).thenReturn(MEMBER_ID);
        when(assignmentRepository.save(any(Assignment.class))).thenAnswer(invocation -> {
            Assignment assignment = invocation.getArgument(0);
            ReflectionTestUtils.setField(assignment, "id", ASSIGNMENT_ID);
            return assignment;
        });

        AssignmentCreateResponse response = assignmentService.create(USER_ID, STUDY_ID, request);

        verify(assignmentRepository).save(assignmentCaptor.capture());
        Assignment assignment = assignmentCaptor.getValue();
        verify(assignmentAccessPolicy).requireCanCreateAssignment(leader);
        assertThat(response.assignmentId()).isEqualTo(ASSIGNMENT_ID);
        assertThat(assignment.getStudy()).isSameAs(study);
        assertThat(assignment.getSubmissions()).singleElement()
                .satisfies(submission -> assertThat(submission.getMember()).isSameAs(member));
        assertThat(assignment.getNextRemindAt()).isEqualTo(remindAt);
        verify(notificationService).createAssignmentCreatedEventNotifications(assignment, List.of(member), USER_ID);
    }

    @Test
    @DisplayName("과제 생성 정책이 거부하면 과제를 생성하지 않는다")
    void rejectCreateWhenPolicyDeniesTest() {
        StudyMember member = mock(StudyMember.class);
        AssignmentCreateRequest request = new AssignmentCreateRequest(
                "과제 제목", "과제 내용", "링크 제출", SubmissionTarget.MEMBERS_ONLY,
                SubmissionVisibility.LEADER_ONLY, NOW.plusDays(1), List.of()
        );
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(member);
        doThrow(new AuthException(AuthErrorCode.ACCESS_DENIED))
                .when(assignmentAccessPolicy).requireCanCreateAssignment(member);

        assertAccessDenied(() -> assignmentService.create(USER_ID, STUDY_ID, request));

        verify(assignmentAccessPolicy).requireCanCreateAssignment(member);
        verifyNoInteractions(assignmentRepository, assignmentSubmissionRepository);
    }

    @Test
    @DisplayName("직접 고른 제출 대상에 잠금 전에 읽은 후보가 아닌 멤버가 있으면 과제를 생성하지 않는다")
    void rejectCreateWhenSubmitterJoinedAfterCandidatesRead() {
        StudyMember leader = mock(StudyMember.class);
        StudyMember member = studyMember(MEMBER_ID, 2L);
        StudyMember joinedMember = mock(StudyMember.class);
        when(joinedMember.getId()).thenReturn(30L);
        AssignmentCreateRequest request = new AssignmentCreateRequest(
                "과제 제목", "과제 내용", "링크 제출", null, SubmissionVisibility.LEADER_ONLY,
                NOW.plusDays(1), List.of(), null, List.of(MEMBER_ID, 30L)
        );
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(leader);
        when(studyMemberRepository.findIdentitiesByStudyId(STUDY_ID)).thenReturn(List.of(
                new StudyMemberIdentityProjection(MEMBER_ID, 2L)));
        when(studyMemberRepository.findAllByStudyId(STUDY_ID)).thenReturn(List.of(member, joinedMember));

        assertThatThrownBy(() -> assignmentService.createAssignment(USER_ID, STUDY_ID, request))
                .isInstanceOf(AssignmentException.class)
                .extracting(exception -> ((AssignmentException) exception).getErrorCode())
                .isEqualTo(AssignmentErrorCode.INVALID_SUBMITTER_IDS);
        verifyNoInteractions(assignmentRepository, notificationService);
    }

    @Test
    @DisplayName("범위로 고른 제출 대상은 잠금 전에 읽은 후보가 아닌 멤버를 빼고 과제를 생성한다")
    void excludeJoinedMemberWhenCreatingBySubmissionTarget() {
        StudyMember leader = mock(StudyMember.class);
        StudyMember member = studyMember(MEMBER_ID, 2L);
        when(member.isLeader()).thenReturn(false);
        StudyMember joinedMember = mock(StudyMember.class);
        when(joinedMember.getId()).thenReturn(30L);
        AssignmentCreateRequest request = new AssignmentCreateRequest(
                "과제 제목", "과제 내용", "링크 제출", SubmissionTarget.MEMBERS_ONLY,
                SubmissionVisibility.LEADER_ONLY, NOW.plusDays(1), List.of()
        );
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(leader);
        when(studyRepository.getByIdForShareOrThrow(STUDY_ID)).thenReturn(mock(Study.class));
        when(studyMemberRepository.findIdentitiesByStudyId(STUDY_ID)).thenReturn(List.of(
                new StudyMemberIdentityProjection(MEMBER_ID, 2L)));
        when(studyMemberRepository.findAllByStudyId(STUDY_ID)).thenReturn(List.of(member, joinedMember));

        Assignment assignment = assignmentService.createAssignment(USER_ID, STUDY_ID, request);

        assertThat(assignment.getSubmissions()).singleElement()
                .satisfies(submission -> assertThat(submission.getMember()).isSameAs(member));
        verify(notificationService).createAssignmentCreatedEventNotifications(assignment, List.of(member), USER_ID);
    }

    @Test
    @DisplayName("과제 수정 정책이 거부하면 과제를 조회하거나 수정하지 않는다")
    void rejectUpdateWhenPolicyDeniesTest() {
        StudyMember member = mock(StudyMember.class);
        AssignmentUpdateRequest request = new AssignmentUpdateRequest("수정 제목", null, null, null, null, null, null);
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(member);
        doThrow(new AuthException(AuthErrorCode.ACCESS_DENIED))
                .when(assignmentAccessPolicy).requireCanUpdateAssignment(member);

        assertAccessDenied(() -> assignmentService.update(USER_ID, STUDY_ID, ASSIGNMENT_ID, request));

        verify(assignmentAccessPolicy).requireCanUpdateAssignment(member);
        verifyNoInteractions(assignmentRepository, assignmentSubmissionRepository);
    }

    @Test
    @DisplayName("과제 삭제 정책이 거부하면 과제를 조회하거나 삭제하지 않는다")
    void rejectDeleteWhenPolicyDeniesTest() {
        StudyMember member = mock(StudyMember.class);
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(member);
        doThrow(new AuthException(AuthErrorCode.ACCESS_DENIED))
                .when(assignmentAccessPolicy).requireCanDeleteAssignment(member);

        assertAccessDenied(() -> assignmentService.delete(USER_ID, STUDY_ID, ASSIGNMENT_ID));

        verify(assignmentAccessPolicy).requireCanDeleteAssignment(member);
        verifyNoInteractions(assignmentRepository, assignmentSubmissionRepository);
    }

    @Test
    @DisplayName("요청한 스터디에서 과제를 찾지 못하면 수정할 수 없다")
    void updateWhenAssignmentNotFoundInStudyTest() {
        StudyMember leader = mock(StudyMember.class);
        AssignmentUpdateRequest request = new AssignmentUpdateRequest("수정 제목", null, null, null, null, null, null);
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(leader);
        when(assignmentRepository.getByIdAndStudyIdForUpdateOrThrow(ASSIGNMENT_ID, STUDY_ID))
                .thenThrow(new AssignmentException(AssignmentErrorCode.ASSIGNMENT_NOT_FOUND));

        assertAssignmentNotFound(() -> assignmentService.update(USER_ID, STUDY_ID, ASSIGNMENT_ID, request));

        verify(assignmentAccessPolicy).requireCanUpdateAssignment(leader);
        verify(assignmentRepository, never()).save(any(Assignment.class));
    }

    @Test
    @DisplayName("과제 삭제 시 소속 스터디를 확인하고 애그리거트 루트를 삭제한다")
    void deleteAssignmentAsLeaderTest() {
        StudyMember leader = mock(StudyMember.class);
        Assignment assignment = assignmentWithId(ASSIGNMENT_ID);
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(leader);
        when(assignmentRepository.getByIdAndStudyIdForUpdateOrThrow(ASSIGNMENT_ID, STUDY_ID)).thenReturn(assignment);

        assignmentService.delete(USER_ID, STUDY_ID, ASSIGNMENT_ID);

        verify(assignmentAccessPolicy).requireCanDeleteAssignment(leader);
        verify(assignmentRepository).delete(assignment);
    }

    @Test
    @DisplayName("요청한 스터디에서 과제를 찾지 못하면 삭제할 수 없다")
    void deleteWhenAssignmentNotFoundInStudyTest() {
        StudyMember leader = mock(StudyMember.class);
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(leader);
        when(assignmentRepository.getByIdAndStudyIdForUpdateOrThrow(ASSIGNMENT_ID, STUDY_ID))
                .thenThrow(new AssignmentException(AssignmentErrorCode.ASSIGNMENT_NOT_FOUND));

        assertAssignmentNotFound(() -> assignmentService.delete(USER_ID, STUDY_ID, ASSIGNMENT_ID));

        verify(assignmentAccessPolicy).requireCanDeleteAssignment(leader);
        verify(assignmentRepository, never()).delete(any(Assignment.class));
    }

    @Test
    @DisplayName("스터디에 참여하지 않은 사용자는 과제 상세 정보를 조회할 수 없다")
    void getDetailByNonParticipantTest() {
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID))
                .thenThrow(new StudyMemberException(StudyMemberErrorCode.STUDY_ACCESS_DENIED));

        assertThatThrownBy(() -> assignmentService.getDetail(USER_ID, STUDY_ID, ASSIGNMENT_ID))
                .isInstanceOf(StudyMemberException.class)
                .extracting(exception -> ((StudyMemberException) exception).getErrorCode())
                .isEqualTo(StudyMemberErrorCode.STUDY_ACCESS_DENIED);
        verifyNoInteractions(assignmentRepository, assignmentSubmissionRepository);
    }

    @Test
    @DisplayName("요청한 스터디에서 과제를 찾지 못하면 상세 정보를 조회할 수 없다")
    void getDetailWhenAssignmentNotFoundInStudyTest() {
        StudyMember member = mock(StudyMember.class);
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(member);
        when(assignmentRepository.getByIdAndStudyIdOrThrow(ASSIGNMENT_ID, STUDY_ID))
                .thenThrow(new AssignmentException(AssignmentErrorCode.ASSIGNMENT_NOT_FOUND));

        assertAssignmentNotFound(() -> assignmentService.getDetail(USER_ID, STUDY_ID, ASSIGNMENT_ID));
    }

    @Test
    @DisplayName("리더가 과제 목록을 조회하면 제출 인원과 완료 인원을 반환하고 다음 cursor를 계산한다")
    void getListForLeaderTest() {
        StudyMember leader = mock(StudyMember.class);
        Assignment firstAssignment = assignmentSummaryMock(300L);
        Assignment secondAssignment = assignmentSummaryMock(200L);
        Assignment nextPageAssignment = mock(Assignment.class);
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(leader);
        when(leader.isLeader()).thenReturn(true);
        when(assignmentRepository.findByCursor(STUDY_ID, null, PageRequest.of(0, 3)))
                .thenReturn(List.of(firstAssignment, secondAssignment, nextPageAssignment));
        when(assignmentRepository.findProgressByIdIn(List.of(300L, 200L))).thenReturn(List.of(
                new AssignmentProgressProjection(300L, 3, 2, NOW.plusDays(1)),
                new AssignmentProgressProjection(200L, 2, 2, null)));

        AssignmentListResponse response = assignmentService.getList(USER_ID, STUDY_ID, null, 2, AssignmentSort.LATEST,
                null);

        assertThat(response.hasNext()).isTrue();
        assertThat(response.nextCursor()).isEqualTo(200L);
        assertThat(response.assignments()).extracting(AssignmentSummaryResponse::id)
                .containsExactly(300L, 200L);
        assertThat(response.assignments().getFirst().memberCount()).isEqualTo(3);
        assertThat(response.assignments().getFirst().completeCount()).isEqualTo(2);
        assertThat(response.assignments().getFirst().isComplete()).isFalse();
        assertThat(response.assignments().getFirst().remindAt()).isEqualTo(NOW.plusDays(1));
        assertThat(response.assignments().getLast().isComplete()).isTrue();
        verify(assignmentSubmissionRepository).findAllByAssignmentIdInAndMemberId(
                List.of(300L, 200L), leader.getId());
    }

    @Test
    @DisplayName("리더가 제출 현황을 조회하면 완료 및 미완료 스터디원을 분류한다")
    void getAssignmentSubmissionStatusTest() {
        Assignment assignment = assignmentWithId(ASSIGNMENT_ID);
        assignment.addReminders(List.of(NOW.plusDays(1)), NOW);
        StudyMember leader = mock(StudyMember.class);
        List<AssignmentSubmitterStatusProjection> statuses = List.of(
                new AssignmentSubmitterStatusProjection(MEMBER_ID, "완료자", "complete.png", true, NOW, null),
                new AssignmentSubmitterStatusProjection(22L, "미완료자", "incomplete.png", false, null,
                        NOW.minusHours(1))
        );
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(leader);
        when(assignmentRepository.getByIdAndStudyIdOrThrow(ASSIGNMENT_ID, STUDY_ID)).thenReturn(assignment);
        when(assignmentSubmissionRepository.findAllSubmitterStatusesByAssignmentId(ASSIGNMENT_ID))
                .thenReturn(statuses);
        when(profileImageUrlResolver.resolveForMembers(List.of(MEMBER_ID, 22L)))
                .thenReturn(Map.of(MEMBER_ID, "current-complete.png", 22L, "current-incomplete.png"));

        AssignmentSubmissionStatusResponse response = assignmentService.getAssignmentSubmissionStatus(
                USER_ID, STUDY_ID, ASSIGNMENT_ID);

        assertThat(response.memberCount()).isEqualTo(2);
        assertThat(response.completeCount()).isEqualTo(1);
        assertThat(response.incompleteCount()).isEqualTo(1);
        assertThat(response.completeMembers()).extracting(AssignmentSubmissionStatusResponse.CompleteMember::id)
                .containsExactly(MEMBER_ID);
        assertThat(response.completeMembers()).singleElement()
                .satisfies(member -> {
                    assertThat(member.submittedAt()).isEqualTo(NOW);
                    assertThat(member.profileImage()).isEqualTo("current-complete.png");
                });
        assertThat(response.incompleteMembers()).singleElement()
                .satisfies(member -> {
                    assertThat(member.lastRemindAt()).isEqualTo(NOW.minusHours(1));
                    assertThat(member.profileImage()).isEqualTo("current-incomplete.png");
                });
        verify(profileImageUrlResolver).resolveForMembers(List.of(MEMBER_ID, 22L));
        verify(assignmentAccessPolicy).requireCanReadAssignmentSubmissionStatus(leader);
        verify(assignmentSubmissionRepository).findAllSubmitterStatusesByAssignmentId(ASSIGNMENT_ID);
    }

    @Test
    @DisplayName("제출 현황 조회 정책이 거부하면 저장소 조회를 중단한다")
    void rejectAssignmentSubmissionStatusWhenPolicyDeniesTest() {
        StudyMember member = mock(StudyMember.class);
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(member);
        doThrow(new AuthException(AuthErrorCode.ACCESS_DENIED))
                .when(assignmentAccessPolicy).requireCanReadAssignmentSubmissionStatus(member);

        assertAccessDenied(() -> assignmentService.getAssignmentSubmissionStatus(USER_ID, STUDY_ID,
                ASSIGNMENT_ID));

        verify(assignmentAccessPolicy).requireCanReadAssignmentSubmissionStatus(member);
        verifyNoInteractions(assignmentRepository, assignmentSubmissionRepository, profileImageUrlResolver);
    }

    @Test
    @DisplayName("스터디원이 과제 목록을 조회하면 제출 상태를 한 번에 조회한다")
    void getListForMemberTest() {
        StudyMember member = mock(StudyMember.class);
        Assignment firstAssignment = assignmentWithId(ASSIGNMENT_ID);
        Assignment secondAssignment = assignmentWithId(200L);
        AssignmentSubmission submitted = AssignmentSubmission.create(member, firstAssignment);
        submitted.submit("제출 내용", null, NOW);
        List<AssignmentSubmission> statuses = List.of(
                submitted,
                AssignmentSubmission.create(member, secondAssignment)
        );
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(member);
        when(member.getId()).thenReturn(MEMBER_ID);
        when(assignmentRepository.findByCursor(
                STUDY_ID, null, PageRequest.of(0, 11)
        ))
                .thenReturn(List.of(firstAssignment, secondAssignment));
        when(assignmentSubmissionRepository.findAllByAssignmentIdInAndMemberId(
                List.of(ASSIGNMENT_ID, 200L), MEMBER_ID
        )).thenReturn(statuses);

        AssignmentListResponse response = assignmentService.getList(USER_ID, STUDY_ID, null, 10, AssignmentSort.LATEST,
                null);

        assertThat(response.hasNext()).isFalse();
        assertThat(response.nextCursor()).isNull();
        assertThat(response.assignments()).hasSize(2);
        assertThat(response.assignments().getFirst().memberCount()).isNull();
        assertThat(response.assignments().getFirst().completeCount()).isNull();
        assertThat(response.assignments().getFirst().remindAt()).isNull();
        assertThat(response.assignments().getFirst().submissionStatus()).isEqualTo(SubmissionStatus.SUBMITTED);
        assertThat(response.assignments().getLast().submissionStatus()).isEqualTo(SubmissionStatus.NOT_SUBMITTED);
        verify(assignmentSubmissionRepository).findAllByAssignmentIdInAndMemberId(
                List.of(ASSIGNMENT_ID, 200L), MEMBER_ID
        );
    }

    @Test
    @DisplayName("과제가 없으면 빈 목록을 반환한다")
    void getEmptyListTest() {
        StudyMember member = mock(StudyMember.class);
        when(studyMemberRepository.getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID)).thenReturn(member);
        when(assignmentRepository.findByCursor(
                STUDY_ID, null, PageRequest.of(0, 11)
        )).thenReturn(List.of());

        AssignmentListResponse response = assignmentService.getList(USER_ID, STUDY_ID, null, 10, AssignmentSort.LATEST,
                null);

        assertThat(response.assignments()).isEmpty();
        verifyNoInteractions(assignmentSubmissionRepository);
    }

    @ParameterizedTest
    @ValueSource(ints = {101, Integer.MAX_VALUE})
    @DisplayName("페이지 크기가 최대값을 초과하면 과제 목록 조회를 수행하지 않는다")
    void rejectPageSizeOverMaximumTest(int size) {
        assertThatThrownBy(() -> assignmentService.getList(USER_ID, STUDY_ID, null, size, AssignmentSort.LATEST,
                null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("페이지 크기는 1 이상 100 이하여야 합니다.");

        verify(studyMemberRepository).getByStudyIdAndUserIdOrThrow(STUDY_ID, USER_ID);
        verifyNoInteractions(assignmentRepository, assignmentSubmissionRepository);
    }

    private Assignment assignmentSummaryMock(Long assignmentId) {
        Assignment assignment = mock(Assignment.class);
        when(assignment.getId()).thenReturn(assignmentId);
        when(assignment.getTitle()).thenReturn("과제 제목");
        when(assignment.getContent()).thenReturn("과제 내용");
        when(assignment.getSubmissionMethod()).thenReturn("링크 제출");
        when(assignment.getCloseAt()).thenReturn(NOW.plusDays(7));
        return assignment;
    }

    private Assignment assignmentWithId(Long assignmentId) {
        return assignmentWithId(assignmentId, STUDY_ID);
    }

    private Assignment assignmentWithId(Long assignmentId, Long studyId) {
        return AssignmentTestFixture.assignmentWithId(assignmentId, studyId, NOW);
    }

    private StudyMember studyMember(Long memberId, Long userId) {
        StudyMember member = mock(StudyMember.class);
        User user = mock(User.class);
        when(user.getId()).thenReturn(userId);
        when(member.getId()).thenReturn(memberId);
        when(member.getUser()).thenReturn(user);
        return member;
    }

    private void assertAccessDenied(ThrowingCallable callable) {
        assertThatThrownBy(callable)
                .isInstanceOf(AuthException.class)
                .extracting(exception -> ((AuthException) exception).getErrorCode())
                .isEqualTo(AuthErrorCode.ACCESS_DENIED);
    }

    private void assertAssignmentNotFound(ThrowingCallable callable) {
        assertThatThrownBy(callable)
                .isInstanceOf(AssignmentException.class)
                .extracting(exception -> ((AssignmentException) exception).getErrorCode())
                .isEqualTo(AssignmentErrorCode.ASSIGNMENT_NOT_FOUND);
    }
}
