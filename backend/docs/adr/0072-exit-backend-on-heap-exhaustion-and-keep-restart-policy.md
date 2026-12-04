# 0072. 백엔드 재시작 정책은 그대로 두고, 힙이 부족하면 JVM을 종료한다

- 날짜: 2026-12-04
- 관련 이슈: [#747](https://github.com/woowacourse-teams/2026-ChongChong/issues/747)
- 관련 결정: [ADR-0067](0067-fit-graceful-shutdown-within-docker-stop-timeout.md)의 종료 단계 15초,
  [백엔드 장애 자동 전환](../../../deploy/docs/edge-failover.md)(#635)

## 배경

2026-11-26 dev 실험에서 활성 백엔드 A의 컨테이너를 `docker kill`로 껐다. 컨테이너는 `Exited (137)`로 남았고
65초 뒤 사람이 `docker start`로 띄울 때까지 다시 뜨지 않았다. 띄운 뒤 헬스 200까지 25초가 걸렸고,
그동안 edge upstream에 A 한 대만 있어 89초 동안 모든 요청이 502였다.

백엔드 컨테이너의 재시작 정책은 이미 `restart: unless-stopped`다(`deploy/config/docker-compose.yml`, #87부터).
A/B 배포의 `docker-compose.backend.yml`도 이 서비스를 `extends`로 이어받는다. git 이력·ADR·배포 문서에
정책을 일부러 끄거나 바꾼 기록은 없다.

다시 뜨지 않은 이유는 실험 방법이다. Docker(moby `daemon/kill.go`)는 `docker kill`을 받으면 컨테이너에
"사람이 멈춤" 표시(`HasBeenManuallyStopped`)를 남긴다. 이 표시가 있으면 `always`를 포함한 어떤 정책도
다시 띄우지 않는다. 반대로 앱 프로세스가 스스로 끝나거나 커널 OOM killer가 죽인 경우에는 이 표시가 없어
지금 정책으로 Docker가 다시 띄운다.

남는 빈틈은 Java 힙 부족이다. `OutOfMemoryError`가 나도 JVM은 기본으로 종료하지 않는다. 오류가 난 스레드만
실패하고 프로세스는 떠 있으므로, 고장 난 채로 응답하는 컨테이너를 재시작 정책이 다시 띄울 기회가 없다.

## 결정

- 백엔드 재시작 정책은 `unless-stopped`로 둔다.
- A/B 백엔드의 `JAVA_TOOL_OPTIONS`에 `-XX:+ExitOnOutOfMemoryError`를 넣는다. JVM이 메모리 부족을 보고하는 경로
  (힙, 메타스페이스 등)에서 첫 `OutOfMemoryError`가 나면 JVM이 종료하고, 재시작 정책이 컨테이너를 다시 띄운다.
  옵션은 `BACKEND_JAVA_TOOL_OPTIONS` 바깥에 두어 서버가 힙 옵션을 바꿔도 빠지지 않게 한다.
- 이 옵션의 범위 밖인 `OutOfMemoryError`는 종료되지 않는다. 스레드 생성 실패(Java 25 `JVM_StartThread`는 VM 보고 경로를
  거치지 않고 바로 던진다), direct buffer 부족, 라이브러리·앱 코드가 직접 던진 경우다.
- `docker kill`·`docker stop`처럼 사람이 멈춘 컨테이너는 다시 띄우지 않는다. 배포 스크립트가 교체하려고 멈춘 컨테이너도 같다.
- 응답 없이 멈춘(프로세스는 살아 있는) 경우와 활성 서버가 다시 뜨는 동안의 요청은 재시작 정책의 범위가 아니다.
  자동 장애 전환(#635)이 대기 서버로 넘기는 몫으로 남긴다.
- 정책과 옵션이 빠지지 않도록 `deploy/tests`에서 Compose가 만든 실제 설정을 검사한다.

## 선택 이유

- **크래시에는 이미 동작한다.** 프로세스가 스스로 끝나는 경우는 지금 정책으로 다시 뜬다. 정책을 바꿀 이유가 실험 결과에 없다.
- **사람이 멈춘 컨테이너는 멈춰 있어야 한다.** 배포 스크립트(`backend-release.sh`)는 `docker stop` 뒤 `docker rm`을 하고,
  운영자는 조사하려고 대기 서버를 멈출 수 있다. 이것을 되살리면 교체 중인 슬롯이나 일부러 멈춘 서버가 다시 응답한다.
- **힙 부족은 재시작이 낫다.** 힙이 가득 찬 JVM은 GC에 시간을 쓰며 요청 일부만 실패시키는 상태로 오래 남을 수 있다.
  종료하면 다시 시작해 깨끗한 상태로 돌아온다. 11-26에 수동으로 띄웠을 때 헬스 200까지 25초가 걸렸다(한 번 관측한 값).

## 검토한 대안

### `restart: always`

`docker kill`·`docker stop` 뒤에는 `unless-stopped`와 똑같이 다시 띄우지 않는다. 다른 점은 Docker 데몬이 다시 시작될 때
사람이 멈춘 컨테이너까지 띄운다는 것뿐이라, 실험의 문제를 풀지 못하고 멈춘 대기 서버를 되살리는 위험만 더한다.

### `restart: on-failure:N`

비정상 종료를 N회까지만 다시 띄운다. 무한 재시작을 막지만, N회를 넘기면 사람이 띄울 때까지 멈춰 있어 이번 문제가 다시 생긴다.
대신 `unless-stopped`의 반복 재시작은 아래 위험에 적은 대로 감시로 막아야 한다.

### systemd·cron 감시로 멈춘 컨테이너를 다시 띄우기

`docker kill`까지 복구한다. 대신 사람이 멈춘 것과 죽은 것을 구분하지 못해 배포 교체·조사 중인 컨테이너를 되살린다.
배포 잠금과 감시 사이의 조율도 새로 필요하다.

### Docker 헬스체크 기반 재시작

Docker는 `unhealthy` 컨테이너를 스스로 다시 띄우지 않는다(Swarm 제외). autoheal 같은 별도 감시가 필요하고, 응답 없는 서버를
다시 띄우는 일은 자동 장애 전환과 겹친다.

### `-XX:+HeapDumpOnOutOfMemoryError` 함께 쓰기

종료 전에 heap dump를 남겨 원인 분석에 유리하다. 대신 종료가 늦어지고, 힙 크기만 한 디스크 공간·민감 정보가 든 파일의 보관과
삭제·컨테이너를 지워도 남는 영속 경로·실행 사용자(`chongchong`)의 쓰기 권한을 정해야 한다. 기본 저장 위치인 `/app`은 root 소유라
그대로 쓸 수 없다. 이번에는 추가하지 않고 반복 OOM이 생기면 다시 검토한다.

### `-XX:+CrashOnOutOfMemoryError`

fatal error report와 환경에 따라 core dump를 남긴다. 추가 I/O와 저장 공간이 들고 graceful 종료도 하지 않아, 빠른 복구가 목적인 지금은
`ExitOnOutOfMemoryError`를 고른다.

### 그대로 두고 자동 장애 전환에만 맡기기

코드 변경이 없지만 힙 부족으로 반쯤 고장 난 서버는 헬스체크가 통과하면 전환 대상이 되지 않고 계속 응답한다.

## 영향

### 긍정적 영향

- 힙 부족이 나면 사람이 알아차리지 않아도 컨테이너가 다시 뜬다.
- 재시작 정책과 옵션이 Compose 변경 중에 빠지면 배포 테스트가 실패한다.

### 부정적 영향과 위험

- `ExitOnOutOfMemoryError`는 즉시 종료한다. shutdown hook과 graceful 종료(ADR-0067의 15초 대기)를 모두 건너뛰어
  처리 중이던 요청과 배치가 그 자리에서 잘린다. 커밋하지 않은 DB 작업은 연결이 끊기며 롤백되지만, 이미 커밋한 작업과
  외부 부작용은 남는다. 파일 정리는 선점 횟수를 별도 트랜잭션에서 올리므로, 선점 만료까지 다시 잡히지 않고 마지막 시도였다면
  exhausted로 남을 수 있다(ADR-0067의 복구 절차). 새 결함이 아니라 프로세스가 강제로 끝날 때 원래 있던 위험을 이번 정책에서 받아들인다.
- 다시 뜨는 동안 활성 서버의 요청은 실패한다. upstream이 한 대라 연결 거부로 즉시 502가 난다. 걸리는 시간은 11-26의
  한 번 관측한 25초가 기준일 뿐이고, 재시작 대기·자원 압박·기동 실패에 따라 늘어날 수 있다.
- 부팅 직후 힙 부족이 반복되면 재시작이 계속 이어진다. Docker는 재시작 대기를 100ms부터 두 배씩(최대 1분) 늘리지만,
  컨테이너가 10초 이상 실행되면 대기를 100ms로 되돌린다. 부팅에 약 25초 걸리는 앱이 부팅 뒤 OOM을 반복하면 매번 초기화돼,
  기동 CPU·DB 연결·스케줄러 초기화가 쉬지 않고 반복된다. 재시작 횟수(`RestartCount`)와 종료 로그를 감시하고 원인을 따로 조치해야 한다.
- 이 옵션만으로는 heap dump나 fatal error report가 남지 않고, 앱 로그가 다 기록된다는 보장도 없다. 원인은 기본 표준 출력(컨테이너 로그)에 남는
  `Terminating due to java.lang.OutOfMemoryError` 한 줄(OOM 종류만 보임)과 그 전의 메트릭으로 추적해야 한다.
- 위 범위 밖의 `OutOfMemoryError`(스레드 생성 실패 등)는 지금처럼 프로세스가 고장 난 채로 남는다.

## 미확정 사항

- dev에서 앱 프로세스를 죽였을 때 다시 떠서 헬스 200이 되기까지의 시간. `docker kill`은 위 이유로 검증 방법이 될 수 없다.
- 실제 dev·prod 컨테이너의 정책과 Docker 데몬의 부팅 시 자동 시작 여부. 이번 작업에서는 서버에 접속하지 않았다.

## 후속 작업

- dev 검증은 `docker kill` 대신 Docker 데몬이 도는 Linux 호스트(A 또는 B)에서 앱 프로세스를 직접 죽이는 방식으로 한다.
  Docker API를 거치지 않아 "사람이 멈춤" 표시가 남지 않는다. 먼저 그 호스트의 로컬 Unix socket을 명시해
  `sudo docker -H unix:///var/run/docker.sock inspect -f '{{.State.Running}} {{.State.Pid}}' chongchong-backend`가
  `true`와 1보다 큰 PID인지 확인한 뒤 `sudo kill -9 <PID>`를 보낸다. 멈춘 컨테이너의 PID는 0이라 그대로 `kill -9 0`이 되면
  자기 프로세스 그룹에 신호가 간다. socket을 명시하는 이유는 `DOCKER_HOST`나 context가 원격 데몬을 가리켜도
  `docker context show`는 `default`로 보일 수 있어서다. Docker Desktop(macOS)이나 원격 데몬에서 본 PID는 로컬 프로세스가 아니다.
  컨테이너 안에서 `docker exec ... kill -9 1`을 보내면 커널이 PID 1에 대한 SIGKILL을 무시하므로 검증이 되지 않는다.
