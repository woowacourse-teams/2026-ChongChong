# 블루그린 배포하기

블루그린 배포는 두 백엔드 환경 중 비활성 환경에 새 버전을 배포하고, 준비 상태를 확인한 뒤 요청 대상을 전환하는 방식이다. 이 문서의 A/B는 두 환경을 구분하는 이름이다.

CodeDeploy는 edge 한 대에 배포 파일을 설치하는 In-place 방식으로 설정한다. 앱의 블루그린 전환은 CodeDeploy의 관리형 Blue/Green 기능이 아니라 배포 스크립트와 Nginx가 수행한다. A와 B는 배포할 때마다 활성·대기 역할을 바꾼다.

2026-10-29 prod의 연속 요청 측정과 실제 롤백 결과는 [무중단 배포와 롤백 기록](prod-deployment-verification.md)을 참고한다.

서버 설치가 끝나고 edge를 통해 활성 백엔드의 health 응답을 받을 수 있는 상태에서 시작한다. 처음 구성하는 서버는 [서버 준비](server-setup.md)를 먼저 진행한다.

## 1. 파이프라인을 연결한다

**실행 위치: AWS 콘솔. 이미 구성된 환경은 2번으로 이동한다.**

### 1-1. CodeBuild 프로젝트를 설정한다

**CodeBuild → 빌드 프로젝트 → 대상 프로젝트 → 편집**에서 아래 항목을 확인한다. 새 환경은 기존 정상 빌드 프로젝트의 환경 설정을 기준으로 만든다.

| 설정 화면 | 값 |
| --- | --- |
| 소스 | CodePipeline |
| 환경 → 이미지 | Corretto 25와 ARM64 이미지 빌드를 지원하는 환경. 기존 프로젝트의 이미지·아키텍처 설정 확인 |
| 환경 → 추가 구성 | Docker 빌드용 privileged mode 활성화 |
| Buildspec | 저장소의 buildspec.yml |
| 아티팩트 | CodePipeline |

**환경 → 환경변수**에 아래 값을 입력한다.

| 이름 | 유형 | 값 |
| --- | --- | --- |
| DEPLOYMENT_MODE | 일반 텍스트 | edge |
| DOCKERHUB_REPOSITORY | 일반 텍스트 | 실제 이미지 저장소. 예: docker.io/팀/백엔드 |
| DOCKERHUB_USERNAME | Parameter Store | 사용자명이 저장된 파라미터 경로 |
| DOCKERHUB_TOKEN | Parameter Store | push 토큰이 저장된 파라미터 경로 |

Parameter Store 값은 **Systems Manager → Parameter Store → 파라미터 이름**에서 확인한다. CodeBuild의 서비스 역할에는 이 경로를 읽는 ssm:GetParameters 권한이 필요하다. SecureString에 고객 관리 KMS 키를 썼다면 kms:Decrypt 권한도 확인한다.

> [!IMPORTANT]
> DEPLOYMENT_MODE가 비어 있으면 legacy 배포가 선택된다. A/B 구성에서는 저장 후 값이 **edge**인지 다시 확인한다.

### 1-2. CodeDeploy가 edge를 선택하게 한다

1. **EC2 → edge 인스턴스 → 태그 관리**에서 환경과 역할을 구분할 태그를 확인한다.
2. **CodeDeploy → 애플리케이션**에서 EC2/온프레미스 유형의 애플리케이션을 연다. 없으면 같은 유형으로 만든다.
3. **배포 그룹 생성**에서 환경별 이름을 입력하고 CodeDeploy 서비스 역할을 선택한다.
4. 배포 유형은 **In-place**, 환경 구성은 **Amazon EC2 인스턴스**를 선택한다.
5. 태그 조건을 edge의 태그와 맞추고, 일치하는 인스턴스가 **edge 한 대**인지 확인한다.
6. 배포 구성은 CodeDeployDefault.AllAtOnce를 선택한다. 트래픽 전환은 edge의 Nginx가 담당하므로 이 구성에 별도 로드 밸런서를 연결하지 않는다.

CodeDeploy 서비스 역할은 배포를 관리하는 역할이고, EC2 IAM 역할은 서버가 artifact를 내려받는 역할이다. CodeDeploy 서비스 역할이 없으면 IAM의 CodeDeploy 사용 사례로 생성하고 AWSCodeDeployRole 정책을 연결한다. [AWS 역할 생성 안내](https://docs.aws.amazon.com/codedeploy/latest/userguide/getting-started-create-service-role.html).

자동 롤백을 켜면 실패 시 과거 artifact로 다시 배포한다. 아래 5번의 수동 롤백은 이전 서버로 라우팅을 되돌리는 명령이다.

### 1-3. CodePipeline을 연결한다

**CodePipeline → 파이프라인 생성 또는 기존 파이프라인 편집**에서 다음 세 단계를 연결한다.

| 단계 | 선택할 값 |
| --- | --- |
| Source | GitHub 연결, woowacourse-teams/2026-ChongChong, 대상 환경 브랜치 |
| Build | 1-1의 CodeBuild 프로젝트. Source 출력을 입력으로 사용 |
| Deploy | 1-2의 CodeDeploy 애플리케이션·배포 그룹. Build 출력을 입력으로 사용 |

GitHub 연결이 없으면 Source 단계의 연결 생성으로 저장소 접근을 연결한다. 파이프라인 서비스 역할에는 선택한 연결·CodeBuild·CodeDeploy·artifact S3 접근 권한이 필요하다.

파이프라인 유형은 **V2**, 실행 모드는 **QUEUED**로 설정한다. 생성 화면의 서비스 역할은 새 역할 생성 또는 기존 역할 선택으로 연결한다. [AWS 파이프라인 생성 안내](https://docs.aws.amazon.com/codepipeline/latest/userguide/pipelines-create.html).

Source의 push 트리거는 대상 환경 브랜치와 아래 경로를 포함한다.

~~~text
backend/**
deploy/**
buildspec.yml
appspec.yml
appspec.edge.yml
~~~

**여기까지의 확인 결과:** Source → Build → Deploy가 표시되고, Build는 DEPLOYMENT_MODE=edge인 프로젝트, Deploy는 edge 한 대를 선택한 배포 그룹에 연결돼 있어야 한다.

> [!NOTE]
> 새 파이프라인은 생성 직후 실행될 수 있다. [서버 준비](server-setup.md)의 HTTPS health 확인까지 마친 뒤 생성한다.
> 기존 파이프라인에 편집 내용을 저장하는 경우에도 다음 실행이 새 설정을 사용한다.

## 2. 배포 전 현재 대상을 확인한다

**실행 위치: edge의 SSM 터미널.** 아래 명령은 root 셸에서 실행한다.

~~~bash
sudo -i
source /opt/chongchong/config/edge.env
cat /opt/chongchong/edge-routing/upstream.conf
curl -fsS --resolve "$SERVER_NAME:443:127.0.0.1" -D - \
  "https://$SERVER_NAME/actuator/health"
~~~

본문의 status가 UP이고 X-Deploy-Backend가 upstream의 주소와 같아야 한다. A 주소가 나오면 이번 배포 대상은 B, B 주소가 나오면 대상은 A다.

응답이 없으면 docker logs --tail 100 chongchong-nginx를 확인한다. 앱 오류라면 응답을 담당하는 백엔드에서 docker logs --tail 100 chongchong-backend를 확인한다.

## 3. 배포를 시작한다

**일상 배포:** CodePipeline에서 파이프라인을 열고 **변경 사항 릴리스(Release change)**로 실행한다. 실행 상세의 Source commit이 배포할 commit과 같은지 확인한다. Source → Build → Deploy가 차례로 Succeeded가 되면 완료다.

Build가 실패하면 해당 단계의 **세부 정보 → 빌드 로그**, Deploy가 실패하면 **세부 정보 → 배포 ID → 인스턴스 → 이벤트**에서 실패한 hook 로그를 연다.

**edge에 남아 있는 이미지 정보로 수동 재배포:** 파이프라인과 CodeDeploy 배포가 모두 끝난 상태에서 edge의 root 셸로 실행한다. 수동 롤백과 설정 적용에도 같은 조건이 필요하다. 스크립트의 잠금은 CodeDeploy의 파일 복사까지 막지는 않는다.

~~~bash
cat /opt/chongchong/deploy/image.env
bash /opt/chongchong/deploy/scripts/edge/edge-deploy.sh
~~~

수동 명령은 image.env에 적힌 이미지를 사용한다. 이 파일은 마지막으로 설치된 배포 산출물의 값이므로, 배포 실패나 수동 롤백 뒤에는 현재 활성 앱의 이미지와 다를 수 있다. 이미지 저장소와 태그가 의도한 버전인지 먼저 확인한다. 새 코드를 빌드하려면 파이프라인을 실행한다.

A가 활성인 경우 스크립트는 다음 순서로 동작한다.

~~~mermaid
sequenceDiagram
    participant E as edge
    participant A as backend A
    participant B as backend B
    participant N as Nginx
    E->>N: 현재 A 응답 확인
    E->>B: 설정·이미지 정보·Compose 전달
    B->>B: 이미지 pull 후 앱 교체
    E->>B: readiness 확인
    alt UP
        E->>N: B로 upstream 변경 후 reload
        E->>N: edge loopback HTTPS 응답과 B 주소 확인
        alt 확인 실패
            E->>N: A 라우팅 복원 시도·응답 확인
        end
    else 준비 검사 실패
        Note over E,A: A로 요청을 계속 전달
    end
~~~

준비 검사는 edge에서 대상 서버의 사설 IP로 `/actuator/health/readiness`를 호출해 `status=UP`을 확인한다. 저장소에는 readiness 그룹에 DB 같은 외부 의존성을 추가하는 설정이 없다. readiness 성공만으로 DB·로그인·과제 제출까지 정상임을 보장하지는 않는다. [Spring Boot readiness 설명](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html#actuator.endpoints.kubernetes-probes.external-state).

전환 후에는 `--resolve`로 도메인을 `127.0.0.1`에 연결해 edge의 HTTPS `/actuator/health` 응답과 `X-Deploy-Backend`를 검사한다. 공개 DNS나 CloudFront를 통과하는 검사는 4번에서 별도로 진행한다.

A에서 B로 전환해 성공하면 Deployment verified on backend b가 출력된다. 이전 A 앱은 기존 요청 처리와 롤백을 위해 계속 실행된다.

## 4. 전환 결과를 확인한다

**실행 위치: edge.** 2번의 health 명령을 다시 실행한다. 이번에는 새 백엔드 주소가 나와야 한다.

다음은 **로컬 PC 터미널**에서 실행한다. 실제 사용자가 접근하는 HTTPS 주소를 입력한다.

~~~bash
read -r -p '서비스 URL (예: https://api.example.com): ' SERVICE_URL
curl -fsS --connect-timeout 3 --max-time 10 -D - "$SERVICE_URL/actuator/health"
~~~

HTTP 200과 status UP을 확인한다. CloudFront를 쓰는 경우 이 요청은 CloudFront를 포함한 사용자 경로를 확인한다. 마지막으로 서비스에서 로그인과 주요 조회 API를 직접 실행해 본다.

CloudWatch에서는 A/B별 요청량이 이동했는지, 전체 오류율·응답 시간이 변했는지 확인한다. 지표를 찾는 순서는 [모니터링 확인](monitoring.md)에 있다.

## 5. 실패했을 때 복구한다

| 출력·상황 | 확인할 곳과 조치 |
| --- | --- |
| Candidate not ready | 대상 백엔드의 앱 로그에서 DB·설정·기동 오류 확인. 기존 활성 서버로 요청은 계속 전달된다. |
| Previous Nginx workers are still draining | edge에서 docker top chongchong-nginx -eo pid,args 확인. 이전 연결을 처리하는 worker가 종료된 뒤 재시도한다. |
| Interrupted switch detected | 아래 롤백 명령으로 중단된 전환부터 복구한다. |
| 전환 후 HTTPS 검증 실패 | 스크립트가 이전 경로 복원을 시도한다. 2번 명령으로 현재 응답을 확인한다. |

직전 서버로 돌아가려면 edge에서 실행한다.

~~~bash
bash /opt/chongchong/deploy/scripts/edge/edge-rollback.sh
~~~

이 명령은 이전 서버의 readiness를 확인한 뒤 라우팅을 되돌린다. 이미지·앱 설정·DB 데이터를 과거 상태로 복원하지는 않는다. 이전 앱이 현재 DB·외부 시스템과 호환되는지 확인해야 한다. 복구 후 2번과 4번으로 내부·외부 응답을 확인한다.

복구할 주소는 edge-state/previous-upstream.conf에 있다. 전환이 중단된 경우에는 pending-upstream.conf를 우선 사용한다. 복구 검증에 실패하면 pending 파일이 남고 다음 배포가 차단된다. 이때는 앱·Nginx 오류를 해결한 뒤 롤백 명령을 다시 실행한다.

다음 배포에서 대기 서버를 새 버전으로 덮기 시작하면 그 서버의 이전 버전 롤백 기록은 해제된다. CodeDeploy 자동 롤백은 과거 artifact로 다시 배포하는 방식이며, 앱 설정은 현재 backend.env를 읽는다.

## 앱 설정을 바꿀 때

**실행 위치: edge.**

~~~bash
sudoedit /opt/chongchong/config/backend.env
bash /opt/chongchong/deploy/scripts/edge/edge-deploy.sh
~~~

한 번 배포하면 대기 서버 하나에 새 설정이 적용된다. A/B 모두 반영하려면 첫 전환을 확인하고 이전 연결이 끝난 뒤 한 번 더 배포한다. JWT·DB 설정처럼 두 버전이 함께 사용하는 값은 전환 중에도 양쪽 앱에서 동작해야 한다.

## 파일은 어디에 남는가

| 경로 | 내용 |
| --- | --- |
| edge의 /opt/chongchong/config/edge.env | 주소·도메인·SSH 설정 |
| edge의 /opt/chongchong/config/backend.env | A/B에 전달할 앱 설정 원본 |
| edge의 /opt/chongchong/deploy/image.env | 이번 이미지와 태그 |
| edge의 /opt/chongchong/edge-runtime/ | 실행 중인 Nginx·ADOT 설정 |
| edge의 /opt/chongchong/edge-routing/upstream.conf | 활성 백엔드 주소 |
| edge의 /opt/chongchong/edge-state/ | 배포별 설정 사본과 복구 주소 |
| A/B의 /opt/chongchong/releases/release.*/ | 전달받은 설정·이미지 정보·Compose |
| A/B의 /opt/chongchong/current-backend-release | 앱 시작에 사용한 release |

앱 배포는 Nginx·ADOT를 재생성하지 않는다. 수집기 설정 변경은 [모니터링 문서](monitoring.md)의 적용 명령을 사용한다. Nginx의 `worker_connections` 같은 설정은 해당 파일을 반영한 뒤 reload로 적용할 수 있지만, 컨테이너의 `ulimits`나 마운트 변경에는 재생성이 필요하다. `edge.conf.template`은 컨테이너 시작 때 실제 설정으로 변환되므로 템플릿 수정만으로는 실행 중인 설정이 바뀌지 않는다. 이런 변경은 일상적인 백엔드 전환과 별도로, 아래 **Nginx 이미지 교체·템플릿 반영 절차**로 적용·검증한다.

Nginx는 백엔드 연결을 재사용한다. upstream.conf는 `upstream chongchong_backend { server <IP>:8080; keepalive 32; keepalive_timeout 50s; }` 한 줄이다. 쉬는 연결은 Tomcat keep-alive 제한(60초)보다 먼저 Nginx가 50초에 닫는다. 배포·롤백·장애 전환 스크립트는 항상 이 형식으로 쓰고, keepalive가 없는 이전 형식도 같은 주소로 읽는다. Nginx 1.28에서는 템플릿의 `proxy_http_version 1.1`과 `proxy_set_header Connection ""`가 반영돼야 재사용이 동작하므로 템플릿을 edge-runtime에 설치하고 Nginx 컨테이너를 다시 만들어야 한다. 1.29.7부터는 upstream `keepalive`가 기본으로 켜지고(`keepalive 32 local`, `keepalive_timeout 60s`) 프록시도 기본으로 HTTP/1.1을 쓰며 `Connection` 헤더를 보내지 않는다. 따라서 1.30에서는 keepalive가 없는 이전 형식 upstream.conf도 연결을 재사용하고, 쉬는 연결 제한이 Tomcat과 같은 60초가 된다. 이전 형식은 다음 라우팅 변경 때 스크립트가 새 형식으로 다시 쓸 때까지 남는다. [upstream keepalive](https://nginx.org/en/docs/http/ngx_http_upstream_module.html#keepalive), [CHANGES 1.29.7](https://nginx.org/en/CHANGES-1.30).

백엔드 컨테이너는 `restart: unless-stopped`다. 앱 프로세스가 스스로 끝나거나 OOM killer가 죽이면 Docker가 다시 띄운다. Java 힙이 부족하면 `-XX:+ExitOnOutOfMemoryError`로 JVM이 종료돼 같은 방식으로 다시 뜬다. `docker kill`·`docker stop`으로 멈춘 컨테이너는 사람이 멈춘 것으로 보아 다시 띄우지 않는다. 그래서 자동 재시작은 해당 백엔드 호스트에서 앱 프로세스를 직접 죽여 확인한다. 먼저 로컬 Unix socket을 명시한 `sudo docker -H unix:///var/run/docker.sock inspect -f '{{.State.Running}} {{.State.Pid}}' chongchong-backend`가 `true`와 1보다 큰 PID인지 확인한 뒤(`DOCKER_HOST`가 원격이어도 `docker context show`는 `default`로 보일 수 있다) `sudo kill -9 <PID>`를 보낸다. 멈춘 컨테이너의 PID는 0이라 그대로 kill하면 자기 프로세스 그룹에 신호가 간다. 스레드 생성 실패처럼 JVM이 보고하지 않는 `OutOfMemoryError`는 종료되지 않는다. 결정 근거는 [ADR-0072](../../backend/docs/adr/0072-exit-backend-on-heap-exhaustion-and-keep-restart-policy.md)다.

edge의 배포 사본은 기본 3개를 보관한다. EDGE_DEPLOYMENT_RETENTION_COUNT로 개수를 바꿀 수 있다. 마지막 성공 사본과 복구 중인 자료는 보존한다. 백엔드의 과거 release 디렉터리와 edge의 rollback.* 진단 디렉터리는 자동 정리하지 않는다.

## 선택적 자동 장애 전환과 이미지 보존

[controller 설치·초기화](edge-failover.md)를 수행한 환경에서만 상시 감시와 안정화 후 대기 동기화를 사용한다. 설치만으로 타이머를 활성화하지 않는다. [릴리스 보존·복구 정책](release-retention-and-restore.md)을 함께 확인한다.

빌드는 `deploy/image-pin`을 생성하고 기존 edge 경로도 이를 백엔드에 전달한다. digest가 없는 과거 artifact는 새 buildspec으로 다시 빌드해야 한다.

## Nginx 이미지 교체·템플릿 반영 절차

`docker-compose.edge.yml`의 Nginx 이미지, `edge.conf.template`, `nginx.conf`, 마운트·`ulimits`처럼 컨테이너를 다시 만들어야 반영되는 변경에 쓴다. 앱 배포(CodeDeploy)는 Nginx 컨테이너를 다시 만들지 않으므로 이 절차를 따로 실행한다. dev edge에서 먼저 확인한 뒤 prod edge에 적용한다.

아래 보관·롤백은 이미지와 runtime 설정 파일(`edge.conf.template`, `nginx.conf`)만 되돌린다. Compose 파일의 마운트·`ulimits`를 바꾸는 변경은 이전 Compose 설정을 되돌리는 단계가 없으므로, 그런 변경을 할 때 복구 절차를 따로 정한다.

**실행 위치: edge의 root 셸.** 모든 단계를 같은 셸에서 이어서 실행한다. 4번에서 잡은 잠금은 이 셸이 끝나면 풀린다.

### 1. 진행 중인 작업이 없는지 확인하고 자동 동작을 멈춘다

CodePipeline 실행과 CodeDeploy 배포가 모두 끝났는지 먼저 확인한다. 스크립트 잠금은 CodeDeploy의 파일 복사까지 막지 않는다.

~~~bash
sudo -i
source /opt/chongchong/config/edge.env
cd /opt/chongchong/deploy
ls -l /opt/chongchong/edge-state/failover.json
~~~

**failover.json이 있으면(controller 사용 환경)** 상태를 확인한다.

~~~bash
bash /opt/chongchong/edge-runtime/current/edge-control.sh status
~~~

`pending`이 `null`, `phase`가 `stable` 또는 `degraded`, `operation`이 빈 문자열이어야 한다. `pending`이 남아 있거나 `phase`가 `recovery`면 이 절차를 멈추고 [운영 명령과 복구](edge-failover.md)의 `reconcile` → `status` 순서로 먼저 해결한다. `deploying`·`syncing`·`soaking`이면 그 작업이 끝날 때까지 기다린다.

이미 `hold`가 `true`였는지 적어 둔 뒤 자동 동작을 멈춘다. 처음부터 hold였다면 마지막에 resume하지 않는다.

~~~bash
bash /opt/chongchong/edge-runtime/current/edge-control.sh hold
systemctl show -p Id -p ActiveState chongchong-edge-monitor.service chongchong-edge-finalize.service
bash /opt/chongchong/edge-runtime/current/edge-control.sh status
~~~

두 service의 `ActiveState`가 `inactive` 또는 `failed`여야 한다. 1회 실행 service는 실행 중에 `activating`으로 보이므로, `activating`이나 `active`면 끝날 때까지 기다렸다가 다시 확인한다. `hold`는 이미 시작한 작업을 되감지 않는다. 다시 본 status가 `hold: true`, `pending: null`, `operation: ""`, `phase`가 `stable` 또는 `degraded`면 다음으로 간다.

**failover.json이 없으면(이전 배포 스크립트 환경)** 미완료 전환 표식이 없어야 한다. 있으면 [5. 실패했을 때 복구한다](#5-실패했을-때-복구한다)의 롤백부터 실행한다.

~~~bash
test ! -e /opt/chongchong/edge-state/pending-upstream.conf && echo 'no pending switch'
~~~

### 2. 교체 전 이미지와 runtime 설정을 보관한다

롤백은 태그가 아니라 지금 실행 중인 이미지의 digest로 한다. `nginx:1.28-alpine` 같은 태그는 새 패치가 나오면 다른 이미지를 가리킨다. 실행 중인 설정 파일도 같은 디렉터리에 보관한다.

~~~bash
BACKUP="/opt/chongchong/edge-state/nginx-backup.$(date -u +%Y%m%dT%H%M%SZ)"
install -d -m 700 "$BACKUP"
OLD_IMAGE_ID="$(docker inspect -f '{{.Image}}' chongchong-nginx)"
OLD_IMAGE_REF="$(docker image inspect -f '{{index .RepoDigests 0}}' "$OLD_IMAGE_ID")"
printf '%s\n%s\n' "$OLD_IMAGE_ID" "$OLD_IMAGE_REF" > "$BACKUP/image"
cp -p /opt/chongchong/edge-runtime/edge.conf.template /opt/chongchong/edge-runtime/nginx.conf \
  /opt/chongchong/edge-routing/upstream.conf "$BACKUP/"
docker exec chongchong-nginx nginx -T > "$BACKUP/running-nginx-T"
cat "$BACKUP/image"
~~~

`image`의 두 번째 줄은 `nginx@sha256:...` 형식이어야 한다. 교체 확인이 끝날 때까지 `docker image prune`을 실행하지 않는다. 로컬 이미지가 지워져도 이 digest로 다시 pull할 수 있다. `$BACKUP` 경로는 롤백에서 다시 쓰므로 적어 둔다.

upstream.conf는 이 절차가 바꾸지 않는다. 보관본은 롤백 때 라우팅이 그대로인지 비교하는 데만 쓰고, 복원하지 않는다.

### 3. 새 이미지와 설정을 미리 검사한다

템플릿이나 `nginx.conf`도 바꾸는 경우에만 edge-runtime에 설치한다. 실행 중인 컨테이너는 다시 만들 때까지 이전 파일로 동작한다.

~~~bash
install -m 644 config/nginx/edge.conf.template /opt/chongchong/edge-runtime/edge.conf.template
install -m 644 config/nginx/nginx.edge.conf /opt/chongchong/edge-runtime/nginx.conf
~~~

새 이미지를 받고, 운영 컨테이너와 같은 설정·인증서·upstream으로 entrypoint의 템플릿 변환과 설정 검사를 실행한다. 출력한 최종 설정은 4번에서 실제 컨테이너와 비교한다.

~~~bash
NEW_IMAGE="$(docker compose --env-file /opt/chongchong/config/edge.env \
  -f config/docker-compose.edge.yml config --images nginx)"
echo "$NEW_IMAGE"
docker compose --env-file /opt/chongchong/config/edge.env \
  -f config/docker-compose.edge.yml pull nginx
docker run --rm -e NGINX_ENTRYPOINT_QUIET_LOGS=1 \
  -e SERVER_NAME="$SERVER_NAME" -e NGINX_API_LOG_FORMAT="${NGINX_API_LOG_FORMAT:-main}" \
  -e 'NGINX_ENVSUBST_FILTER=^(SERVER_NAME|NGINX_API_LOG_FORMAT)$' \
  -v /opt/chongchong/edge-runtime/edge.conf.template:/etc/nginx/templates/default.conf.template:ro \
  -v /opt/chongchong/edge-runtime/nginx.conf:/etc/nginx/nginx.conf:ro \
  -v /opt/chongchong/edge-routing:/etc/nginx/upstreams:ro \
  -v /etc/letsencrypt:/etc/letsencrypt:ro \
  "$NEW_IMAGE" nginx -T > "$BACKUP/expected-nginx-T"
~~~

`syntax is ok`와 `test is successful`이 나와야 한다. 템플릿을 바꿨다면 `diff "$BACKUP/running-nginx-T" "$BACKUP/expected-nginx-T"`에 의도한 지시문 변경만 보여야 한다.

검사에 실패하면 컨테이너를 교체하지 않는다. 설치한 runtime 파일을 보관본으로 되돌리고, 1번에서 hold를 새로 걸었다면 5번의 resume으로 원래 상태로 돌린다.

~~~bash
cp -p "$BACKUP/edge.conf.template" "$BACKUP/nginx.conf" /opt/chongchong/edge-runtime/
cmp "$BACKUP/edge.conf.template" /opt/chongchong/edge-runtime/edge.conf.template
cmp "$BACKUP/nginx.conf" /opt/chongchong/edge-runtime/nginx.conf
~~~

실제 upstream이 keepalive 형식인지도 확인한다.

~~~bash
cat /opt/chongchong/edge-routing/upstream.conf
grep -Fq 'keepalive 32; keepalive_timeout 50s;' /opt/chongchong/edge-routing/upstream.conf \
  && echo 'keepalive upstream' || echo 'legacy upstream'
~~~

`legacy upstream`이면 다음 라우팅 변경 전까지 Nginx 기본값을 쓴다. 1.28은 연결을 재사용하지 않고, 1.29.7 이상은 쉬는 연결을 60초까지 유지한다. 위 **파일은 어디에 남는가**의 keepalive 설명을 참고해 진행 여부를 판단한다.

### 4. 잠금을 잡고 컨테이너를 다시 만든다

배포 스크립트·controller와 같은 순서로 deploy.lock, routing.lock을 잡는다. 잡지 못하면 다른 작업이 실행 중이므로 1번부터 다시 확인한다.

~~~bash
exec 9>/opt/chongchong/edge-state/deploy.lock
flock -n 9 || echo 'Another deployment is running'
exec 8>/opt/chongchong/edge-state/routing.lock
flock -n 8 || echo 'A routing operation is running'
~~~

두 `flock`이 모두 메시지 없이 끝나야 한다. 메시지가 나오면 `exec 8>&- 9>&-`로 잡은 잠금을 풀고 멈춘다.

잠금을 쥔 동안에는 `edge-control.sh`(status 포함), `edge-deploy.sh`, `edge-rollback.sh`를 실행하지 않는다. 같은 잠금을 다시 요청해 이 셸이 풀 때까지 멈추거나 실패한다. 이 구간에 monitor timer가 실행되면 routing.lock을 기다리다 120초 제한으로 실패 기록을 남길 수 있으므로 구간을 짧게 유지한다.

잠금을 잡은 뒤 상태를 파일에서 직접 다시 확인한다. 1번 확인 뒤에 상태가 바뀌었을 수 있다.

~~~bash
if [[ -e /opt/chongchong/edge-state/failover.json ]]; then
  python3 -c 'import json,sys; s=json.load(open(sys.argv[1]))
ok = s["hold"] is True and s["pending"] is None and s["operation"] == "" and s["phase"] in ("stable", "degraded")
print("controller state ok" if ok else "STOP: " + json.dumps({k: s[k] for k in ("hold", "pending", "operation", "phase")}))' \
    /opt/chongchong/edge-state/failover.json
else
  test ! -e /opt/chongchong/edge-state/pending-upstream.conf && echo 'no pending switch' || echo 'STOP: pending switch'
fi
cmp "$BACKUP/upstream.conf" /opt/chongchong/edge-routing/upstream.conf && echo 'routing unchanged'
~~~

`STOP`이 나오거나 `routing unchanged`가 나오지 않으면 잠금을 풀고 1번부터 다시 확인한다. 이상이 없으면 컨테이너를 다시 만든다. 이미지와 Compose 설정이 같고 마운트한 파일 내용만 바뀐 경우 Compose는 컨테이너를 그대로 두므로 `--force-recreate`로 항상 다시 만든다.

`up -d`는 새 컨테이너가 요청을 받을 준비가 될 때까지 기다리지 않는다. 그래서 확인은 최대 30초 동안 1초 간격으로 다시 시도하고, 그때까지 통과하지 못한 경우에만 실패로 본다. 롤백에서도 같은 함수를 쓴다.

~~~bash
verify_nginx() {
  local expected="$1" host attempt
  host="$(sed -n 's/.*server \([0-9.]*\):8080.*/\1/p' /opt/chongchong/edge-routing/upstream.conf)"
  for attempt in $(seq 1 30); do
    if docker exec chongchong-nginx nginx -T 2>/dev/null | diff -q "$expected" - > /dev/null &&
        curl -fsS --max-time 3 --resolve "$SERVER_NAME:443:127.0.0.1" -D "$BACKUP/verify-headers" \
          "https://$SERVER_NAME/actuator/health" > "$BACKUP/verify-body" 2> "$BACKUP/verify-error" &&
        grep -Fqi "X-Deploy-Backend: $host:8080" "$BACKUP/verify-headers" &&
        grep -Fq '"status":"UP"' "$BACKUP/verify-body"; then
      echo "nginx verified after ${attempt}s"; return 0
    fi
    sleep 1
  done
  echo 'nginx verification failed for 30s'
  cat "$BACKUP/verify-error"
  docker exec chongchong-nginx nginx -T 2>/dev/null | diff "$expected" - | head -20
  return 1
}
docker compose --env-file /opt/chongchong/config/edge.env \
  -f config/docker-compose.edge.yml --profile metrics up -d --no-deps --force-recreate nginx
verify_nginx "$BACKUP/expected-nginx-T"
docker exec chongchong-nginx nginx -v
~~~

`nginx verified`가 나오고 `nginx -v`가 새 버전이어야 한다. 이 함수는 실제 설정이 사전 검사 결과와 같고, health 본문 status가 UP이며, `X-Deploy-Backend`가 upstream.conf의 주소와 같은지 확인한다. `nginx verification failed`가 나오면 `docker logs --tail 100 chongchong-nginx`를 확인하고 아래 롤백을 같은 잠금 구간에서 실행한다.

다시 만드는 동안 요청이 끊긴다. Compose는 이전 컨테이너에 이미지의 종료 신호인 SIGQUIT을 보낸다. Nginx는 새 연결을 받지 않고 처리 중인 요청을 마치려 하지만, Compose 기본 대기 10초가 지나면 SIGKILL로 종료한다. 이전 컨테이너가 80/443을 놓고 새 컨테이너가 열 때까지는 새 연결이 거부된다. 10초를 넘는 긴 요청은 끊길 수 있으므로 사용자가 적은 시간에 실행한다. 대기 시간을 `up --timeout`으로 늘리면 긴 요청은 더 기다리지만 새 연결이 거부되는 시간도 그만큼 길어진다. [Compose 종료 대기](https://docs.docker.com/reference/compose-file/container-spec/#stop_grace_period).

확인이 끝나면 잠금을 푼다.

~~~bash
exec 8>&- 9>&-
~~~

### 5. 자동 동작을 다시 켠다

controller 환경에서는 status를 다시 확인하고, 1번에서 처음부터 hold가 아니었을 때만 resume한다.

~~~bash
bash /opt/chongchong/edge-runtime/current/edge-control.sh status
bash /opt/chongchong/edge-runtime/current/edge-control.sh resume
~~~

이후 [4. 전환 결과를 확인한다](#4-전환-결과를-확인한다)의 로컬 PC 확인과 CloudWatch 지표 확인을 진행한다.

### 롤백

4번 확인에 실패했거나 이후 문제가 생기면 2번에서 보관한 이미지와 runtime 설정으로 되돌린다. 4번과 같은 잠금 구간에서 실행한다. 잠금을 이미 풀었다면 1번의 상태 확인과 hold, 4번의 잠금·상태 재확인을 다시 거친다. `BACKUP`에는 2번의 보관 경로를 넣는다.

먼저 runtime 설정을 되돌리고 라우팅이 그대로인지 확인한다. upstream.conf가 보관본과 다르면 그 사이 라우팅이 바뀐 것이므로 덮어쓰지 않고 멈춘다. 이때는 `exec 8>&- 9>&-`로 잠금을 먼저 푼 뒤 status로 원인을 확인한다. 잠금을 쥔 채 status를 실행하면 routing.lock을 기다리며 멈춘다.

~~~bash
cp -p "$BACKUP/edge.conf.template" "$BACKUP/nginx.conf" /opt/chongchong/edge-runtime/
cmp "$BACKUP/upstream.conf" /opt/chongchong/edge-routing/upstream.conf && echo 'routing unchanged'
OLD_IMAGE_REF="$(sed -n 2p "$BACKUP/image")"
~~~

이전 이미지와 되돌린 설정으로 다시 만들기 전에 검사한다.

~~~bash
docker run --rm -e NGINX_ENTRYPOINT_QUIET_LOGS=1 \
  -e SERVER_NAME="$SERVER_NAME" -e NGINX_API_LOG_FORMAT="${NGINX_API_LOG_FORMAT:-main}" \
  -e 'NGINX_ENVSUBST_FILTER=^(SERVER_NAME|NGINX_API_LOG_FORMAT)$' \
  -v /opt/chongchong/edge-runtime/edge.conf.template:/etc/nginx/templates/default.conf.template:ro \
  -v /opt/chongchong/edge-runtime/nginx.conf:/etc/nginx/nginx.conf:ro \
  -v /opt/chongchong/edge-routing:/etc/nginx/upstreams:ro \
  -v /etc/letsencrypt:/etc/letsencrypt:ro \
  "$OLD_IMAGE_REF" nginx -T > "$BACKUP/rollback-nginx-T"
~~~

`test is successful`이 나오면 저장소의 Compose 파일 대신 override 파일로 이전 이미지를 지정해 다시 만든다. override는 이미지만 바꾸므로 마운트·`ulimits`는 현재 Compose 파일을 따른다.

~~~bash
printf 'services:\n  nginx:\n    image: %s\n' "$OLD_IMAGE_REF" > "$BACKUP/rollback.compose.yml"
docker compose --env-file /opt/chongchong/config/edge.env \
  -f config/docker-compose.edge.yml -f "$BACKUP/rollback.compose.yml" \
  --profile metrics up -d --no-deps --force-recreate nginx
verify_nginx "$BACKUP/rollback-nginx-T"
docker exec chongchong-nginx nginx -v
~~~

`nginx verified`가 나오고 `nginx -v`가 이전 버전이어야 한다. 셸을 새로 열었다면 4번의 `verify_nginx` 정의부터 다시 실행한다.

확인이 끝나면 4번처럼 잠금을 풀고 5번으로 자동 동작을 다시 켠다. 롤백한 컨테이너는 다음에 이 절차로 다시 만들 때까지 유지되므로, 저장소의 이미지·설정 변경도 되돌린 뒤 다음 교체를 진행한다.
