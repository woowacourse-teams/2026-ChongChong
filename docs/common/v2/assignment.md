# 과제

[← 현재 PRD](README.md) · [구현 범위](scope.md)

## 작성과 설정

리더는 제목·내용·제출 방법·마감 시각을 입력하고 제출물 공개 범위와 제출할 스터디원을 선택한다. 제출 대상 선택 API(#638)와 웹의 개별·전체 선택 폼(#653)이 연결되어 있다.

| 항목 | 현재 정책 |
| --- | --- |
| 제목 | 필수, 공백만 입력 불가, 최대 100자 |
| 내용 | 필수, 공백만 입력 불가, 최대 10,000자 |
| 제출 방법 | 서버 API에서 선택 입력, 생략·null 허용, 최대 10,000자 |
| 마감 시각 | 생성하거나 변경하는 시점보다 미래 |
| 제출 대상 | 현재 스터디 멤버 중 한 명 이상 선택. 리더 본인도 포함 가능 |
| 기존 요청 호환 | 생성 시 `submitterIds`가 없으면 `submissionTarget`으로 일반 멤버 전체 또는 리더 포함 여부 지정. 수정 시에는 기존 대상의 리더 참여만 변경 |
| 공개 범위 | 비공개(`LEADER_ONLY`) 또는 전체 스터디원에게 공개(`ALL_STUDY_MEMBERS`) |
| 웹 생성 폼 초기값 | 현재 멤버 전체 선택(리더 포함), 전체 스터디원 공개 |

‘제출 방법’에는 과제를 어떻게 제출하면 되는지 안내하는 글을 선택적으로 적는다. 생성 시 `submissionMethod`의 생략·null·빈 문자열·공백은 빈 문자열로 저장한다. 수정 시 생략·null은 기존 설명을 유지하고, 빈 문자열·공백은 설명을 지운다. 설명이 없으면 응답에는 빈 문자열을 반환한다. 리더가 제출할 파일 형식을 별도로 지정하는 기능은 없다. 실제 첨부는 공통 과제 첨부 정책으로 형식·크기·개수를 제한한다.
현재 웹 폼은 제출 방법을 필수 입력으로 유지한다. 서버의 선택 입력 정책과 웹 입력 제약이 다르다.

리더는 과제를 수정하거나 삭제할 수 있다. 제출 대상은 마감 후에도 변경할 수 있지만 0명으로 만들 수는 없다.
과제를 만든 뒤 가입한 멤버는 자동으로 제출 대상이 되지 않으며, 리더가 나중에 추가할 수 있다.

## 제출 대상 선택과 변경

- 새 생성·수정 요청은 `submitterIds`에 최종 제출 대상의 스터디 멤버 ID 전체 목록을 보낸다. 사용자 계정 ID가 아니며, 리더가 참여하려면 본인의 멤버 ID도 포함한다.
- 전체 선택은 현재 스터디 멤버의 ID를 모두 보내는 방식이다. 별도의 전체 선택 플래그나 이후 가입자의 자동 추가 기능은 없다.
- 빈 목록, 중복 ID, 다른 스터디의 멤버 ID는 거부한다. 생성 시 `submitterIds`와 호환용 `submissionTarget`을 모두 생략하면 거부한다.
- 두 필드를 함께 보내면 `submitterIds`가 우선한다. 수정 시 두 필드를 모두 생략하거나 null로 보내면 기존 대상을 유지한다. `submissionTarget`만 보내면 기존 리더 참여 변경 규칙을 적용한다.
- 대상에서 제외해도 기존 제출물 ID·내용·최초 제출 시각·첨부·댓글·알림은 보존한다. 조회는 기존 공개 범위를 따르며 제출·수정은 재추가 후 허용한다.
- 제외된 사람은 현재 제출 현황·완료 인원·미완료 과제·리마인드 수신 대상에서 빠진다. 제출 완료 목록에는 보존된 제출물이 계속 포함된다.

이는 과제의 제출 대상에서 제외하는 정책이다. 과제 삭제, 스터디 탈퇴·방출, 회원 탈퇴의 기존 삭제 정책은 그대로다.
웹은 개별·전체 선택과 수정 시 기존 submitterIds의 초기 선택을 지원한다. 선택한 현재 멤버가 없으면 다음 단계로 진행할 수 없다. 내 제출 조회의 assigned=false를 반영한 제외된 제출물의 수정 제한 표시는 아직 연결되지 않았다.
웹 수정 폼은 기존 closeAt도 전송하므로 마감 후에는 마감 시각을 미래로 변경하지 않으면 서버의 @Future 검증으로 대상·예약·첨부 수정도 거부된다. 서버는 closeAt을 생략한 부분 수정으로 마감 후 대상 변경을 허용한다.

## 목록 정렬

과제 목록 API는 최신순·마감순·미제출순을 지원한다(#668). 기본값은 마감순이며 웹의 정렬 선택 UI는 아직 연결되지 않았다.

| 정렬 | 기준 |
| --- | --- |
| 최신순 (`LATEST`) | 과제 ID가 큰 순서로 표시 |
| 마감순 (`DEADLINE`) | 마감 전 과제를 먼저, 마감된 과제를 뒤에 표시. 각 그룹에서는 마감 시각이 빠른 순서이며 같은 시각이면 최신순 |
| 미제출순 (`UNSUBMITTED`) | 본인이 현재 제출 대상이며 아직 제출하지 않은 과제를 먼저 표시. 나머지는 뒤에 표시하며 각 그룹에서는 최신순 |

마감 시각과 현재 시각이 같으면 마감 전으로 취급한다. 미제출순에는 마감 후 미제출도 포함하지만, 제출 대상에서 제외되었거나 처음부터 대상이 아닌 과제는 우선하지 않는다. 리더도 전체 멤버의 현황이 아닌 본인의 제출 상태를 기준으로 정렬한다. 정렬은 표시 순서만 바꾸며 조회할 수 있는 과제를 제외하지 않는다.

다음 페이지는 같은 정렬 옵션과 응답의 `nextCursor`로 요청한다. 정렬을 변경하면 커서를 생략하고 첫 페이지부터 조회한다. 목록은 조회 시점의 상태를 사용하므로 페이지 사이에 마감 시각이 지나거나 마감·제출·대상 상태가 바뀌면 순서가 달라질 수 있다. 상태 변경 후에는 첫 페이지부터 다시 조회한다. 마감순·미제출순에서 커서 과제가 삭제되면 서버는 404를 반환하며, 클라이언트는 커서를 생략하고 다시 조회해야 한다.

근거: [과제 목록 서비스](../../../backend/src/main/java/withoutc/chongchong/assignment/service/AssignmentService.java), [정렬 조회 쿼리](../../../backend/src/main/java/withoutc/chongchong/assignment/repository/AssignmentRepository.java), [목록 API 명세](../../../backend/docs/openapi/paths/assignments/collection.yaml).

## 과제 제출과 제출물 공개

제출 대상인 사용자는 내용과 링크를 입력해 과제를 제출하고, 나중에 자신의 제출물을 수정할 수 있다. 서버는 내용과 링크를 각각 최대 10,000자까지 받는다. 서버는 업로드 완료된 파일을 과제·제출물에 첨부할 수 있고, 제출 결과에는 내용·링크·첨부 중 하나 이상이 있어야 한다.

과제 상세·내 제출·제출물 상세의 첨부 응답은 `downloadUrl`을 제공한다. 이미지는 미리보기용 `imageUrl`도 제공한다. 다운로드 URL은 기존 상세 조회 권한을 확인한 뒤 발급하며, 만료 시 상세를 다시 조회한다. 웹 첨부 목록에도 다운로드 링크가 연결되어 있다. 실제 S3 다운로드와 배포 여부는 별도 확인 대상이다. 자세한 정책은 [파일 업로드와 다운로드](file.md)를 따른다.

웹 제출·수정 폼도 내용·링크·첨부 중 하나 이상을 요구한다. 링크만 또는 첨부만 제출할 수 있다.
제출물 상세 조회 `GET /api/studies/{studyId}/assignments/{assignmentId}/submissions/{submissionId}`는 미제출 항목의 `createdAt`과 비어 있는 `content`에 `null`을 반환할 수 있다. 웹의 `submissionDetailSchema`도 두 값의 null을 허용한다.
내 제출 조회 `GET /api/studies/{studyId}/assignments/{assignmentId}/submissions/my`는 별도의 `userAssignmentSubmitDetailSchema`로 검증한다. `NOT_SUBMITTED`, `MISSING`, `NOT_ASSIGNED` 상태에서는 두 필드를 요구하지 않으며, 값이 없거나 `null`이라는 이유로 검증이 실패하지 않는다.
근거: [제출 폼](../../../frontend/web/src/features/assignment/components/AssignmentSubmissionForm.tsx), [웹 응답 검증](../../../frontend/web/src/features/assignment/responseSchemas.ts), [제출 API 스키마](../../../backend/docs/openapi/components/schemas/assignment-submissions.yaml).

마감이 지나도 제출하거나 수정할 수 있다. 다만 마감 후 처음 제출하면 지각 제출로 표시한다. 다시 제출하거나 내용을 고쳐도 최초 제출 시각은 바뀌지 않는다.

비공개 과제의 제출물은 리더와 제출자 본인만 볼 수 있다. 공개 과제에서는 현재 스터디에 소속된 멤버가 제출 완료 목록과 내용을 볼 수 있다. 웹에서 공개 여부를 선택할 수 있고, 일반 멤버도 공개된 제출물을 확인할 수 있다.
전체 멤버의 제출·미제출 현황을 조회하는 API는 공개 여부와 관계없이 리더만 사용할 수 있다.

## 제출 상태를 구분하는 기준

| 상태 | 판정 |
| --- | --- |
| 대상 아님 (`NOT_ASSIGNED`) | 과제 목록에서는 현재 제출 대상이 아닌 사용자. 내 제출 조회에서는 대상이 아니면서 기존 제출 완료 기록이 없는 사용자 |
| 미제출 (`NOT_SUBMITTED`) | 제출 대상이지만 아직 제출하지 않았고, 마감 시각을 지나지 않음 |
| 마감 후 미제출 (`MISSING`) | 제출 대상이지만 제출하지 않은 채 마감 시각이 지남 |
| 정상 제출 (`SUBMITTED`) | 마감 시각까지 처음 제출함 |
| 지각 제출 (`LATE_SUBMITTED`) | 마감 시각이 지난 뒤 처음 제출함 |

내 제출 조회의 `assigned`는 현재 제출 대상 여부다. 제외된 사람에게도 기존 제출물이 있으면 `assigned: false`와 함께 `SUBMITTED` 또는 `LATE_SUBMITTED` 및 내용을 반환한다. 수정 가능 여부를 제출 상태만으로 판단하면 안 된다.

웹은 기존 다섯 가지 상태를 구분해 보여주지만 `assigned`에 따른 수정 제한은 아직 반영하지 않았다. 마감과 정확히 같은 시각에 제출해도 정상 제출이다.
제출 완료 목록에서도 지각 제출 배지를 표시하고, 각 제출물의 상세 화면으로 이동할 수 있다.
근거: [제출 완료 목록](../../../frontend/web/src/features/assignment/components/CompletedSubmissionList.tsx).
리더가 마감 시각을 바꾸면 변경된 마감과 최초 제출 시각을 비교해 정상 제출인지 지각 제출인지 다시 판단한다.
리더에게 보여주는 완료 인원에는 정상 제출과 지각 제출을 모두 포함한다.

## 알림과 예약

사용자가 처음 과제를 제출하면 제출자 본인을 제외한 스터디 리더에게 알림을 만든다. 다시 제출하거나 내용을 수정할 때는 추가로 알리지 않는다.
리더가 제출했을 때 다른 리더에게 알릴지는 코드에 검토 항목으로 남아 있다. 현재 코드는 리더가 제출한 경우에도 같은 규칙을 적용한다.

서버에는 아직 제출하지 않은 대상에게 예약 알림을 보내는 기능이 있다. 앞으로의 시각만 예약할 수 있으며, 예약 목록을 생략하거나 `null`로 보내면 기존 예약을 유지한다. 빈 배열을 보내면 아직 발송하지 않은 예약을 지운다.
웹 작성·수정 폼에서 예약을 입력하며 상세 응답의 `remindAts`로 기존 예약을 불러와 유지·추가·삭제한다. 상세 응답은 미래의 대기 예약만 오름차순으로 반환한다. null 원소나 지난 시각을 포함한 변경 요청은 거부하고 기존 제목·예약을 보존한다.

근거: [과제 모델](../../../backend/src/main/java/withoutc/chongchong/assignment/entity/Assignment.java), [제출 상태](../../../backend/src/main/java/withoutc/chongchong/assignment/entity/AssignmentSubmission.java), [제출 서비스](../../../backend/src/main/java/withoutc/chongchong/assignment/service/AssignmentSubmissionService.java), [조회·수정 권한](../../../backend/src/main/java/withoutc/chongchong/assignment/policy/AssignmentAccessPolicy.java), [웹 폼](../../../frontend/web/src/features/assignment/components/AssignmentFormFunnel.tsx), [일반 멤버 상세](../../../frontend/web/src/features/assignment/components/MemberAssignmentDetailContent.tsx), [상태 표시](../../../frontend/web/src/features/assignment/constants.ts).
