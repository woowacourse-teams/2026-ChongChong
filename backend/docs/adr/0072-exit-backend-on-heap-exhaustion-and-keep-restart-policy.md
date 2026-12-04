# 0072. 백엔드 재시작 정책은 그대로 두고, 힙이 부족하면 JVM을 종료한다

- 날짜: 2026-12-04
- 관련 이슈: 없음(PR을 올릴 때 연결)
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
- A/B 백엔드의 `JAVA_TOOL_OPTIONS`에 `-XX:+ExitOnOutOfMemoryError`를 넣는다. 첫 `OutOfMemoryError`에서 JVM이
  종료하고, 재시작 정책이 컨테이너를 다시 띄운다. 옵션은 `BACKEND_JAVA_TOOL_OPTIONS` 바깥에 두어 서버가 힙 옵션을
  바꿔도 빠지지 않게 한다.
- `docker kill`·`docker stop`처럼 사람이 멈춘 컨테이너는 다시 띄우지 않는다. 배포 스크립트가 교체하려고 멈춘 컨테이너도 같다.
- 응답 없이 멈춘(프로세스는 살아 있는) 경우와 활성 서버가 다시 뜨는 동안의 요청은 재시작 정책의 범위가 아니다.
  자동 장애 전환(#635)이 대기 서버로 넘기는 몫으로 남긴다.
- 정책과 옵션이 빠지지 않도록 `deploy/tests`에서 Compose가 만든 실제 설정을 검사한다.

## 선택 이유

- **크래시에는 이미 동작한다.** 프로세스가 스스로 끝나는 경우는 지금 정책으로 다시 뜬다. 정책을 바꿀 이유가 실험 결과에 없다.
- **사람이 멈춘 컨테이너는 멈춰 있어야 한다.** 배포 스크립트(`backend-release.sh`)는 `docker stop` 뒤 `docker rm`을 하고,
  운영자는 조사하려고 대기 서버를 멈출 수 있다. 이것을 되살리면 교체 중인 슬롯이나 일부러 멈춘 서버가 다시 응답한다.
- **힙 부족은 재시작이 낫다.** 힙이 가득 찬 JVM은 GC에 시간을 쓰며 요청 일부만 실패시키는 상태로 오래 남을 수 있다.
  종료하면 25초 뒤 깨끗한 상태로 돌아온다.

## 검토한 대안

### `restart: always`

`docker kill`·`docker stop` 뒤에는 `unless-stopped`와 똑같이 다시 띄우지 않는다. 다른 점은 Docker 데몬이 다시 시작될 때
사람이 멈춘 컨테이너까지 띄운다는 것뿐이라, 실험의 문제를 풀지 못하고 멈춘 대기 서버를 되살리는 위험만 더한다.

### `restart: on-failure:N`

비정상 종료를 N회까지만 다시 띄운다. 무한 재시작을 막지만, N회를 넘기면 사람이 띄울 때까지 멈춰 있어 이번 문제가 다시 생긴다.
Docker는 재시작 사이 대기를 100ms부터 두 배씩 늘리므로 무한 재시작의 부하도 크지 않다.

### systemd·cron 감시로 멈춘 컨테이너를 다시 띄우기

`docker kill`까지 복구한다. 대신 사람이 멈춘 것과 죽은 것을 구분하지 못해 배포 교체·조사 중인 컨테이너를 되살린다.
배포 잠금과 감시 사이의 조율도 새로 필요하다.

### Docker 헬스체크 기반 재시작

Docker는 `unhealthy` 컨테이너를 스스로 다시 띄우지 않는다(Swarm 제외). autoheal 같은 별도 감시가 필요하고, 응답 없는 서버를
다시 띄우는 일은 자동 장애 전환과 겹친다.

### 그대로 두고 자동 장애 전환에만 맡기기

코드 변경이 없지만 힙 부족으로 반쯤 고장 난 서버는 헬스체크가 통과하면 전환 대상이 되지 않고 계속 응답한다.

## 영향

### 긍정적 영향

- 힙 부족이 나면 사람이 알아차리지 않아도 컨테이너가 다시 뜬다.
- 재시작 정책과 옵션이 Compose 변경 중에 빠지면 배포 테스트가 실패한다.

### 부정적 영향과 위험

- `ExitOnOutOfMemoryError`는 즉시 종료한다. graceful 종료(ADR-0067)를 거치지 않아 처리 중이던 요청은 끊긴다.
- 다시 뜨는 약 25초 동안 활성 서버의 요청은 실패한다. upstream이 한 대라 연결 거부로 즉시 502가 난다.
- 힙 부족이 시작 직후 반복되면 재시작이 이어진다. 원인은 로그의 `Terminating due to java.lang.OutOfMemoryError`로 찾는다.
- 메타스페이스·스레드 생성 실패처럼 힙 밖의 `OutOfMemoryError`도 종료 대상이다.

## 미확정 사항

- dev에서 앱 프로세스를 죽였을 때 다시 떠서 헬스 200이 되기까지의 시간. `docker kill`은 위 이유로 검증 방법이 될 수 없다.
- 실제 dev·prod 컨테이너의 정책과 Docker 데몬의 부팅 시 자동 시작 여부. 이번 작업에서는 서버에 접속하지 않았다.

## 후속 작업

- dev 검증은 `docker kill` 대신 호스트에서 앱 프로세스를 직접 죽이는 방식으로 한다.
  `sudo kill -9 "$(docker inspect -f '{{.State.Pid}}' chongchong-backend)"`. Docker API를 거치지 않아 "사람이 멈춤" 표시가 남지 않는다.
  컨테이너 안에서 `docker exec ... kill -9 1`을 보내면 커널이 PID 1에 대한 SIGKILL을 무시하므로 검증이 되지 않는다.
