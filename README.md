# CronoEstudos

Aplicativo pessoal de controle de tempo de estudos, construído em **HTML, CSS e JavaScript puro**. O fluxo principal funciona localmente com **IndexedDB**; o Firebase é opcional e seu SDK só é carregado ao abrir Ajustes. A pasta `www/` é compartilhada pelo navegador, desktop (**Electron**) e Android (**Capacitor**).

## Funcionalidades

- Cronômetro por matéria e assunto, com troca de assunto na mesma sessão e modo Pomodoro opcional.
- Notas vinculadas a cada segmento de estudo, exibidas no histórico do calendário.
- Lembretes para a próxima sessão, com vínculo opcional a uma matéria e um assunto.
- Calendário, histórico, estatísticas, provas e backup JSON.
- No Android, navegação por menu lateral e rotação conforme a orientação do aparelho.
- No desktop, janela Electron com opção de continuar na bandeja do sistema.

## Estrutura do projeto

```text
crono-estudos/
├── www/                       # Código web compartilhado (navegador, Electron, Capacitor)
│   ├── index.html             # Shell responsivo SPA (sidebar desktop / menu lateral móvel)
│   ├── manifest.json          # Metadados PWA
│   ├── icons/
│   │   └── icon.svg           # Ícone vetorial offline
│   ├── css/
│   │   ├── base.css           # Tokens do tema escuro, reset e utilitários
│   │   ├── layout.css         # Navegação responsiva, cards, botões, modais e toasts
│   │   └── views.css          # Estilos das telas responsivas
│   └── js/
│       ├── namespace.js       # Estado global compartilhado e helpers (uid, escapeHtml, resolve)
│       ├── time.js            # Cálculos por timestamp, formatação e regra de truncamento
│       ├── db.js              # Camada IndexedDB (schema v4: pausas, provas, lembretes e backup JSON)
│       ├── timer.js           # Ciclo de vida de sessões, segmentos e modo Pomodoro opcional
│       ├── ui.js              # Ícones SVG inline, modais, confirmação e toasts
│       ├── sound.js           # Alertas sonoros Web Audio offline e notificações
│       ├── charts.js          # Gráficos SVG nativos (rosca + barras clicáveis)
│       ├── app.js             # Inicialização, navegação, loop visual e retorno de background
│       └── views/
│           ├── study.js       # Tela Estudar (destaque de prova + cronômetro + Pomodoro opcional)
│           ├── subjects.js    # CRUD de matérias e assuntos
│           ├── exams.js       # CRUD de provas/vestibulares com contagem regressiva e fixação
│           ├── calendar.js    # Calendário mensal + histórico detalhado (descansos separados)
│           ├── stats.js       # Estatísticas em 2 níveis (Matérias → Assuntos)
│           ├── reminders.js   # Lembretes pessoais vinculados opcionalmente à matéria/assunto
│           └── settings.js    # Limite máximo de segmento, Pomodoro padrão, som e backup JSON
├── electron/
│   ├── main.js                # Processo principal Electron (splash + janela principal)
│   ├── preload.js             # Ponte contextBridge segura
│   └── splash.html            # Tela de carregamento animada (tema escuro)
├── build/
│   ├── icon.ico               # Ícone multi-tamanho do Windows (16 a 256px)
│   └── icon.png               # Ícone 512x512 para Electron
├── resources/
│   ├── icon.png               # Ícone 1024x1024 (fonte para @capacitor/assets)
│   ├── icon-foreground.png    # Camada frontal transparente (ícone adaptativo Android)
│   ├── icon-background.png    # Camada de fundo sólida (#131823)
│   └── splash.png             # Splash screen 2732x2732 para Android
├── android/                   # Projeto Capacitor/Gradle, serviço e smoke test nativo
├── tests/                     # Testes automatizados do Node.js
├── capacitor.config.json      # Configuração Capacitor apontando webDir para "www"
└── package.json               # Configuração electron-builder e scripts Electron/Capacitor
```

## Modelo de dados (IndexedDB `crono_estudos_db`)

- **`subjects`**: `{ id, name, color, createdAt, updatedAt }`
- **`topics`**: `{ id, subjectId, name, createdAt, updatedAt }` (índice `by_subject`)
- **`sessions`**: `{ id, startTime, endTime, active, createdAt }` (índice `by_start`)
- **`segments`**:
  - `id`, `sessionId`, `subjectId`, `topicId`
  - `subjectNameSnapshot`, `subjectColorSnapshot`, `topicNameSnapshot` (preservam o histórico mesmo se você remover a matéria/assunto depois)
  - `startTime`, `endTime` (timestamps em ms)
  - `rawDurationMs` (duração real: `endTime - startTime`)
  - `durationMs` (duração contabilizada após aplicar o limite máximo)
  - `truncated` (`true` se `rawDurationMs > limite`)
  - `maxDurationSnapshotMs` (limite vigente no momento do fechamento)
- **`breaks`**: períodos de descanso do modo Pomodoro (`{ id, sessionId, startTime, endTime, rawDurationMs, durationMs, cycle, skipped, createdAt }`) — salvos separadamente e **excluídos** dos totais de horas, calendário e gráficos de estudo.
- **`exams`**: provas/vestibulares cadastrados pelo usuário (`{ id, name, date ('YYYY-MM-DD'), createdAt, updatedAt }`, índice `by_date`).
- **`reminders`**: lembretes para retomar um assunto (`{ id, text, subjectId?, topicId?, subjectNameSnapshot?, topicNameSnapshot?, done, createdAt, updatedAt }`, índice `by_created`). Os nomes salvos preservam o contexto se a matéria ou o assunto for removido depois.
- **`segments.note`**: anotação opcional do que foi estudado ou ficou em dúvida naquele segmento; `noteUpdatedAt` registra a última edição.
- **`settings`**: `{ key, value }` (armazena `maxSegmentMs`, padrão **15 horas**, `pomodoro`, padrão **50m estudo / 5m descanso**, e `pinnedExamId` para fixar manualmente uma prova na tela inicial)

## Como a precisão e o truncamento funcionam

1. Ao iniciar uma sessão, são gravados os timestamps exatos de `session.startTime` e `segment.startTime` no IndexedDB.
2. A duração vem da diferença entre timestamps (`Date.now() - startTime`); os intervalos da interface só atualizam o que aparece na tela. Assim, o cálculo não depende de um contador que perde segundos quando o app fica em segundo plano ou é reaberto.
3. Ao clicar em **Trocar assunto / matéria**, o segmento atual é fechado com o exato timestamp `switchTime` e um novo segmento começa no mesmo `switchTime`, mantendo o cronômetro geral da sessão contínuo.
4. Ao fechar um segmento (troca ou fim de sessão), se `endTime - startTime` exceder a configuração de **duração máxima de segmento** (padrão 15h, editável em **Ajustes**), `durationMs` é limitado ao máximo configurado, `truncated` é marcado como `true` e o registro exibe o selo visual **Truncado** junto ao tempo bruto.

## Como executar

### Testes automatizados

Os testes usam o executor nativo do Node.js e não instalam dependências adicionais:

```powershell
npm.cmd test
```

O smoke test instrumentado e o APK podem ser compilados com o JDK e SDK configurados:

```powershell
cd android
.\gradlew.bat :app:assembleDebugAndroidTest :app:assembleDebug
```

Com um dispositivo conectado e autorizado por USB, execute `.\gradlew.bat :app:connectedDebugAndroidTest` dentro de `android/` para instalar o teste, abrir a Activity e rodar o smoke test no aparelho.

### 1. No navegador
Abra [www/index.html](www/index.html) diretamente ou sirva a pasta `www/` com qualquer servidor estático local.

### 2. Empacotar para Windows (.exe) com Electron + electron-builder

**Pré-requisito:** Node.js LTS instalado.

```powershell
npm.cmd ci
```

Testar o app desktop (com splash screen e ícone próprio):

```powershell
npm.cmd run electron:start
```

Gerar o instalador `.exe` (NSIS x64):

```powershell
npm.cmd run electron:build:win
```

O instalador será gerado em:

```text
dist/CronoEstudos-Setup-1.0.4.exe
```

Antes de cada nova publicação, aumente a versão. Para uma correção/atualização pequena:

```powershell
npm.cmd run version:patch
```

Esse comando atualiza `package.json`, `package-lock.json`, o número do instalador Windows e o nome/código de versão Android. Use `npm.cmd run version:minor` para uma nova leva de recursos compatíveis e `npm.cmd run version:major` para uma mudança grande. Depois gere o `.exe` ou sincronize e gere o APK. A versão atual deste projeto é **1.0.4**.

No desktop, clicar no **X** oculta o CronoEstudos na bandeja do sistema perto do relógio; o app e o cronômetro continuam ativos. Clique no ícone para reabrir. Para encerrar completamente, clique com o botão direito no ícone e escolha **Sair**. Gere e instale novamente o `.exe` para receber essa mudança.

### 3. Empacotar para Android (.apk) com Capacitor

**Pré-requisitos:** Node.js LTS, Android Studio com **Android SDK Platform 37** e Java JDK 21+. O APK é compatível com Android 8.0 (API 26) ou superior.

Instalar as dependências registradas no `package-lock.json`:

```powershell
npm.cmd ci
```

Adicionar a plataforma Android (apenas na primeira vez):

```powershell
npm.cmd run cap:add:android
```

Gerar os ícones (incluindo adaptativos) e a splash screen a partir da pasta `resources/`:

```powershell
npm.cmd run assets:android
```

Sincronizar o código web de `www/` para o projeto Android:

```powershell
npm.cmd run cap:sync
```

Gerar o APK:
- **Pelo Android Studio (mais fácil):** execute `npm.cmd run cap:android` e depois clique em **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
- **Pela linha de comando (Gradle):**

```powershell
cd android
.\gradlew.bat assembleDebug
```

O APK de instalação será salvo em:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

No Android, o cabeçalho e o conteúdo ocupam linhas separadas. A navegação fica no menu lateral aberto pelo botão de três linhas; a Activity acompanha a orientação definida pelo aparelho, permitindo girar para paisagem.

*(Sempre que editar arquivos dentro de `www/`, rode `npm.cmd run cap:sync` antes de gerar um novo APK.)*

## Sincronização Firebase (desktop e celular)

O Firebase é opcional: sem login, o CronoEstudos continua usando apenas o IndexedDB local. O SDK é carregado quando Ajustes é aberto. Com login, matérias, assuntos, sessões, segmentos, pausas e lembretes são sincronizados pela conta; histórico, calendário e estatísticas são reconstruídos a partir do cache local. A sincronização tenta ocorrer ao entrar, a cada 30 segundos e quando a conexão volta.

### Configurar o Firebase

1. Acesse [Firebase Console](https://console.firebase.google.com/) e crie um projeto.
2. Em **Authentication → Sign-in method**, habilite **E-mail/senha**.
3. Em **Firestore Database**, crie um banco (região mais próxima) e abra a aba **Regras**. Use estas regras para limitar cada usuário aos próprios dados:

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{collection}/{recordId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

4. Em **Configurações do projeto → Geral → Seus apps**, clique no ícone **Web** (`</>`) e registre um app (por exemplo, `CronoEstudos`). Não é necessário habilitar Hosting.
5. Na configuração exibida pelo Firebase, copie `apiKey`, `authDomain`, `projectId`, `appId` e `messagingSenderId` para o objeto `firebaseConfig` no início de `www/js/firebase-sync.js`, substituindo os valores `COLE_AQUI`.
6. Gere novamente o instalador desktop com `npm.cmd run electron:build:win`. Para Android, execute `npm.cmd run cap:sync` e gere um novo APK no Android Studio.
7. Abra Ajustes em cada dispositivo, crie uma conta com e-mail/senha no primeiro e use o mesmo login no outro.

A chave `apiKey` da configuração web identifica o projeto Firebase e não é uma senha administrativa. A proteção dos dados depende das regras do Firestore acima; nunca coloque uma chave de conta de serviço no aplicativo. O primeiro dispositivo que entrar envia seus dados locais, e os outros dispositivos baixam registros ausentes. O cache fica no IndexedDB de cada instalação.

## Catálogo inicial de matérias

Na primeira abertura do app, o CronoEstudos cria um catálogo editável com matérias e assuntos-base de preparação geral para ENEM e vestibulares. A lista inclui Matemática, Português, Literatura, Redação, Inglês, Espanhol, Física, Química, Biologia, História Geral e do Brasil, Geografia, Filosofia, Sociologia, Artes, Educação Física e temas interdisciplinares. A seleção foi organizada com base nas áreas e objetos de conhecimento da [Matriz de Referência do ENEM (Inep)](https://www.gov.br/inep/pt-br/centrais-de-conteudo/acervo-linha-editorial/publicacoes-institucionais/avaliacoes-e-exames-da-educacao-basica/matrizes-de-referencia-enem) e no [programa de disciplinas da FUVEST](https://www.fuvest.br/wp-content/uploads/fuvest2026_guia-provas.pdf).

O catálogo é inserido apenas uma vez em cada instalação. Seus dados existentes são mantidos; matérias com o mesmo nome recebem os assuntos-base que estiverem faltando. Você continua podendo criar, editar e remover matérias e assuntos pela tela **Matérias & Assuntos**. A lista é uma base geral, então confira também o edital e a lista de leituras obrigatórias do vestibular que você vai prestar.

