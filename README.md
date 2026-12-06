# Ritmo Personal

Cópia do Ritmo para distribuição por convite. Cada pessoa cria uma senha e escolhe as próprias preferências. O app inclui treinos em casa, avatares 3D, sugestões de refeições, diário e painel de convites.

## Instalar na VPS

1. Clone o repositório ou extraia o pacote na VPS. Aponte o DNS de um domínio ou subdomínio para o IP da VPS. Use uma VPS com Docker e o plugin Docker Compose. Libere as portas TCP 80 e 443 para que o Caddy emita o certificado HTTPS.
2. Copie o arquivo de exemplo e preencha o domínio real em **RITMO_DOMAIN**. Informe somente o hostname, por exemplo **ritmo.exemplo.com**.

   ~~~sh
   cp .env.example .env
   ~~~

3. Inicie os serviços e confira o estado.

   ~~~sh
   docker compose up -d --build
   docker compose ps
   ~~~

4. Abra o subdomínio no navegador. A primeira tela é a de login. O banco fica na VPS e armazena as senhas como hashes scrypt. As portas da aplicação Node e o arquivo SQLite ficam atrás do Caddy.

## Gerar convites no painel

Para criar a primeira conta de administrador, gere um link de ativação reservado ao responsável pelo aplicativo.

~~~sh
docker compose exec app node scripts/admin.mjs
~~~

O link de ativação é de uso único e vale por uma hora. Abra-o para escolher o e-mail e a senha da conta administrativa. Depois, entre pelo aplicativo e abra **Meu perfil → Painel de convites**. No painel, clique em **Gerar convite** e **Copiar link**. Se quiser vincular o convite a um e-mail, preencha o campo antes de gerar.

Gere um link por participante e compartilhe em mensagem privada. O convite vale por 72 horas e pode ser usado uma vez. Com o e-mail em branco, a pessoa informa o endereço no cadastro. O comando **node scripts/convite.mjs --email pessoa@exemplo.com** continua disponível para uso no terminal.

## Recuperar uma senha

No piloto, a pessoa pode usar **Esqueci minha senha** na entrada e pedir um link a quem enviou seu convite. Gere o link com o e-mail da conta e envie-o em particular, após confirmar a identidade da pessoa.

~~~sh
docker compose exec app node scripts/recuperar.mjs --email pessoa@exemplo.com
~~~

O link é de uso único, expira em 30 minutos e encerra as sessões abertas quando uma nova senha é salva. Gerar outro link manual invalida o anterior.

Para disponibilizar a solicitação por e-mail, configure **SMTP_HOST**, **SMTP_PORT**, **SMTP_FROM**, **SMTP_USER** e **SMTP_PASSWORD** no arquivo local **.env**, com permissões restritas, e recrie o contêiner do app. Use um remetente autorizado no provedor SMTP. A porta 465 usa TLS direto. Nas demais portas, a aplicação exige STARTTLS.

Para uma VPS com o proxy externo **dc-proxy**, use **docker compose -f compose.vps.yaml** em lugar de **docker compose**. Esse arquivo conecta o app ao proxy existente com o alias **ritmo-personal-app**, na porta interna 3000. Configure no proxy apenas a rota do domínio destinado ao Ritmo.

## Dados e manutenção

- O cadastro, as preferências e as medidas iniciais ficam no volume **ritmo_data**. As senhas são armazenadas como hashes scrypt. O login usa cookies com validade de 30 dias e o logout revoga a sessão.
- O diário, as medidas de acompanhamento e as sessões de treino ficam no navegador, separados por conta. A tela Histórico permite exportar e restaurar uma cópia. Os dados do Ritmo original não são importados automaticamente. Para migrar seu histórico, encerre a sessão de treino atual antes de exportar e restaure o arquivo na nova conta.
- Faça backup do volume do app antes de atualizações. Uma cópia a frio pode ser feita com o app parado usando **docker compose stop app**, **docker compose cp app:/data ./backup-ritmo** e **docker compose start app**. Proteja a pasta de backup como o banco de produção.
- O aplicativo inclui os avatares 3D Microsoft Rocketbox. Veja a licença e os créditos em **app/ritmo-avatares.LICENSE.txt**. Alguns modelos 3D alternativos são carregados pelo jsDelivr conforme a escolha de personagem.

## Testar localmente

Com Node.js 24 ou superior, execute **node --test**. Para testar com SMTP, instale também as dependências com **npm ci**. Para subir o aplicativo local, use **node server/index.js** e abra **http://127.0.0.1:3000**. Gere um convite local com **node scripts/convite.mjs --email teste@example.com --url http://127.0.0.1:3000**.

## Como é feita a personalização

- **Objetivos.** O perfil oferece metas para perder peso, manter-se ativo ou ganhar massa muscular. Quando informado, o peso inicial junto com a altura permite calcular o IMC. A meta escolhida de perda de peso também aparece no acompanhamento. [OMS, sobrepeso e IMC](https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight/) · [Ministério da Saúde, Peso Saudável](https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/programa-peso-saudavel/peso-saudavel/)
- **Treino.** O app combina dias disponíveis, experiência, tempo, equipamento, atividade aeróbica e objetivo. As metas populacionais aparecem na tela Treino. O plano inicial é ajustado à disponibilidade declarada e pode ficar abaixo da referência semanal. [OMS, atividade física](https://www.who.int/publications/i/item/9789240015128) · [ACSM, treinamento resistido em adultos saudáveis](https://pubmed.ncbi.nlm.nih.gov/41843416/)
- **Alimentação.** As ideias de refeições partem da preferência alimentar e do tempo de preparo. Elas privilegiam a variedade e alimentos in natura ou minimamente processados. As quantidades e as necessidades clínicas requerem avaliação individual. [Guia Alimentar brasileiro](https://www.gov.br/saude/pt-br/assuntos/saude-brasil/publicacoes-para-promocao-a-saude/guia_alimentar_populacao_brasileira_2ed.pdf/view) · [OMS, alimentação saudável](https://www.who.int/health-topics/healthy-diet/)
