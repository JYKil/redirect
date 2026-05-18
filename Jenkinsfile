pipeline {
    agent {
        node {
            label ''
            customWorkspace '/opt/redirect-server'
        }
    }

    options {
        buildDiscarder(logRotator(numToKeepStr: '5'))
        timeout(time: 15, unit: 'MINUTES')
        disableConcurrentBuilds()
        gitLabConnection('gitlab')
    }

    environment {
        COMPOSE_PROJECT_NAME = 'redirect-server'
        REDIRECT_ENV_FILE = '/etc/redirect-server.env'
        HEALTH_URL = 'http://127.0.0.1:3001/health'
        SMOKE_BASE_URL = 'http://127.0.0.1:3001'
    }

    stages {
        stage('준비') {
            steps {
                updateGitlabCommitStatus name: 'jenkins', state: 'running'
                sh 'test -f "$REDIRECT_ENV_FILE"'
            }
        }

        stage('이미지 빌드') {
            steps {
                sh 'docker compose build --pull'
            }
        }

        stage('테스트') {
            steps {
                sh 'docker compose run --rm --no-deps redirect-server npm test'
            }
        }

        stage('배포') {
            steps {
                sh 'docker compose up -d --force-recreate --remove-orphans'
            }
        }

        stage('헬스체크') {
            steps {
                sh '''
                    for i in $(seq 1 20); do
                      curl -fsS "$HEALTH_URL" && exit 0
                      sleep 1
                    done
                    docker compose logs --tail=100 redirect-server || true
                    exit 1
                '''
            }
        }

        stage('스모크 테스트') {
            steps {
                sh 'BASE_URL="$SMOKE_BASE_URL" ./scripts/smoke-test.sh'
            }
        }
    }

    post {
        success {
            updateGitlabCommitStatus name: 'jenkins', state: 'success'
        }
        failure {
            updateGitlabCommitStatus name: 'jenkins', state: 'failed'
            sh 'docker compose logs --tail=100 || true'
        }
        aborted {
            updateGitlabCommitStatus name: 'jenkins', state: 'canceled'
        }
        always {
            sh 'docker image prune -f || true'
        }
    }
}
