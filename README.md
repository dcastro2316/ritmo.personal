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

O link de ativação é de uso único e vale por uma hora. Abra-o para escolher o e-mail e a senha da conta administrativa. Depois, entre pelo aplicativo e abra **Meu perfil → Painel do administrador**. Na seção **Convites**, clique em **Gerar convite** e **Copiar link**. Se quiser vincular o convite a um e-mail, preencha o campo antes de gerar.

Para enviar o convite por e-mail, preencha o e-mail e clique em **Gerar e enviar por e-mail**. O convite fica vinculado a esse endereço, chega com o link de uso único e as respostas vão para o e-mail do administrador. O botão só funciona com o SMTP configurado (veja **Recuperar uma senha**). Sem SMTP, ele aparece desativado. Se o envio falhar, o link continua válido e aparece no painel para ser copiado. Cada endereço recebe no máximo 3 envios a cada 15 minutos.

### Painel do administrador

O topo do painel (`/admin`) mostra quantos participantes estão cadastrados, quantos usaram o app no período escolhido (hoje, 7, 30 ou 90 dias, ou datas livres) e quantos estão usando agora. As contas de administração aparecem na tabela, mas não entram nesses números.

- **Usou o app:** a pessoa abriu o app com a sessão ativa naquele dia (horário de Brasília). O registro de uso começa na versão que trouxe o painel, então os períodos anteriores aparecem vazios.
- **Usando agora:** com o app aberto e visível, o navegador avisa o servidor a cada 30 segundos. Conta quem avisou no último 1,5 minuto.
- **Tabela de usuários:** mostra os dados do cadastro e do perfil, a situação da triagem de saúde (sem as respostas individuais), o último acesso, os dias de uso e as sessões abertas. Dá para buscar por nome ou e-mail, ordenar clicando no título da coluna e baixar a planilha em CSV. Contas criadas antes do painel aparecem com o cadastro como "Antes do registro". Senhas e tokens nunca saem do servidor.

Gere um link por participante e compartilhe em mensagem privada. O convite vale por 72 horas e pode ser usado uma vez. Com o e-mail em branco, a pessoa informa o endereço no cadastro. O comando **node scripts/convite.mjs --email pessoa@exemplo.com** continua disponível para uso no terminal.

## Recuperar uma senha

No piloto, a pessoa pode usar **Esqueci minha senha** na entrada e pedir um link a quem enviou seu convite. Gere o link com o e-mail da conta e envie-o em particular, após confirmar a identidade da pessoa.

~~~sh
docker compose exec app node scripts/recuperar.mjs --email pessoa@exemplo.com
~~~

O link é de uso único, expira em 30 minutos e encerra as sessões abertas quando uma nova senha é salva. Gerar outro link manual invalida o anterior.

Para disponibilizar a solicitação por e-mail, configure **SMTP_HOST**, **SMTP_PORT**, **SMTP_FROM**, **SMTP_USER** e **SMTP_PASSWORD** no arquivo local **.env**, com permissões restritas, e recrie o contêiner do app. Use um remetente autorizado no provedor SMTP. A porta 465 usa TLS direto. Nas demais portas, a aplicação exige STARTTLS.

Para uma VPS com o proxy externo **dc-proxy**, use **docker compose -f compose.vps.yaml** em lugar de **docker compose**. Esse arquivo conecta o app ao proxy existente com o alias **ritmo-personal-app**, na porta interna 3000. Configure no proxy apenas a rota do domínio destinado ao Ritmo.

O limite de tentativas usa o último endereço do cabeçalho **X-Forwarded-For**. Confirme que o **dc-proxy** acrescenta o IP real do visitante a esse cabeçalho, como fazem o Caddy e o **$proxy_add_x_forwarded_for** do nginx. Se o proxy repassar o cabeçalho enviado pelo visitante sem acrescentar o IP, o limite por endereço pode ser contornado. O app envia **Strict-Transport-Security** quando **APP_URL** usa HTTPS, inclusive atrás de outro proxy.

## Dados e manutenção

- O cadastro, as preferências e as medidas iniciais ficam no volume **ritmo_data**. As senhas são armazenadas como hashes scrypt. O login usa cookies com validade de 30 dias e o logout revoga a sessão.
- Em **Meu perfil → Conta e privacidade**, a pessoa troca a senha (os outros aparelhos saem da conta), encerra as sessões dos outros aparelhos, apaga os registros do navegador ao sair e exclui a própria conta. A exclusão apaga do banco o usuário, o perfil e as sessões. A conta de administração não pode ser excluída pelo app.
- Doze senhas erradas seguidas bloqueiam por 15 minutos o par e-mail e endereço de rede. Um limite mais alto por conta, de 120 tentativas, reduz ataques distribuídos sem permitir que terceiros bloqueiem a conta com poucas tentativas.
- O diário, as medidas de acompanhamento e as sessões de treino ficam no navegador, separados por conta. A tela Histórico permite exportar e restaurar uma cópia. Os dados do Ritmo original não são importados automaticamente. Para migrar seu histórico, encerre a sessão de treino atual antes de exportar e restaure o arquivo na nova conta.
- Faça backup do volume do app antes de atualizações. Uma cópia a frio pode ser feita com o app parado usando **docker compose stop app**, **docker compose cp app:/data ./backup-ritmo** e **docker compose start app**. Proteja a pasta de backup como o banco de produção.
- A foto de destaque feminina (**app/hero-feminino.webp**) é de @marcuschanmedia no Pexels (https://www.pexels.com/photo/woman-lifting-dumbbells-at-the-gym-18060165/), sob a licença do Pexels, que permite uso comercial sem crédito obrigatório. Ela aparece para quem informou sexo feminino no cadastro; nos demais casos, o app usa **app/hero.webp**.
- O aplicativo inclui os avatares 3D Microsoft Rocketbox. Veja a licença e os créditos em **app/ritmo-avatares.LICENSE.txt**. Alguns modelos 3D alternativos são carregados pelo jsDelivr conforme a escolha de personagem, fixados em commits específicos para que o conteúdo não mude sem revisão. Confirme a licença dos repositórios **MMWilliams/char-kit** e **Mesh2Motion/mesh2motion-app** antes de distribuir, ou hospede os arquivos no próprio servidor.

## Testar localmente

Com Node.js 24 ou superior, execute **node --test**. Para testar com SMTP, instale também as dependências com **npm ci**. Para subir o aplicativo local, use **node server/index.js** e abra **http://127.0.0.1:3000**. Gere um convite local com **node scripts/convite.mjs --email teste@example.com --url http://127.0.0.1:3000**.

## Como é feita a personalização

- **Objetivos.** O perfil oferece metas para perder peso, manter-se ativo ou ganhar massa muscular. Quando informado, o peso inicial junto com a altura permite calcular o IMC. A meta escolhida de perda de peso também aparece no acompanhamento. [OMS, sobrepeso e IMC](https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight/) · [Ministério da Saúde, Peso Saudável](https://www.gov.br/saude/pt-br/composicao/saps/promocao-da-saude/programa-peso-saudavel/peso-saudavel/)
- **Medidas e estimativas.** O IMC aparece com a categoria da OMS em cores e por escrito. A cintura é opcional e gera a relação cintura/altura, com alerta a partir de 0,5. Com sexo, idade e rotina informados, o app estima o gasto diário pela equação de Mifflin-St Jeor, soma o treino planejado e sugere a energia diária: déficit de cerca de 500 kcal para perder peso, nunca abaixo de 1.200 kcal para mulheres e 1.500 kcal para homens, ou cerca de 300 kcal a mais para ganhar massa. A proteína fica entre 1,4 e 2,0 g/kg, conforme o objetivo, e acima de IMC 30 usa o peso de referência da altura. O prazo da meta considera de 0,5 a 1 kg por semana, sem passar de 1% do peso. [Mifflin-St Jeor](https://pubmed.ncbi.nlm.nih.gov/2305711/) · [Cintura/altura](https://pubmed.ncbi.nlm.nih.gov/22106927/) · [ISSN, proteína e exercício](https://pubmed.ncbi.nlm.nih.gov/28642676/) · [CDC, ritmo de perda de peso](https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html)
- **Ajuste automático das calorias.** Para quem quer perder peso (com IMC a partir de 25) ou ganhar massa, o app compara a meta com as pesagens registradas em Progresso. Com pelo menos 3 pesagens em 14 dias, calcula a tendência semanal por regressão linear. Se a perda ficar abaixo de 0,5 kg por semana (ou acima de 1 kg ou de 1% do peso), ou se o ganho sair da faixa de 0,25% a 0,5% do peso por semana, a meta muda 150 kcal. O ajuste acontece no máximo a cada 14 dias, soma no máximo ±500 kcal, não fica abaixo do mínimo diário e, para perder peso, não passa da manutenção. A pessoa vê o histórico na tela Alimentação e pode desfazer o último ajuste. O estado fica no navegador (**energyAdjust**) e entra no backup. Ao chegar ao peso desejado, o ajuste para. [Hall et al., Lancet 2011, adaptação do gasto de energia](https://pubmed.ncbi.nlm.nih.gov/21872751/)
- **Triagem de saúde (PAR-Q+).** O perfil traz as 7 perguntas gerais da PAR-Q+, em paráfrase, e uma pergunta sobre gestação ou parto nos últimos 6 meses. Com alguma resposta sim e sem liberação médica, ou com indicação de supervisão médica, todas as sessões ficam leves: 1 série por exercício e cardio em ritmo leve, com aviso no Início e no Treino. Na gestação e no pós-parto, o plano fica leve, o objetivo de perder peso é bloqueado e o app não mostra metas de calorias. A triagem vale por 12 meses; depois o app pede revisão. Perfis antigos sem triagem continuam válidos e mostram um aviso até a pessoa responder. A versão oficial e o acompanhamento das respostas sim (ePARmed-X+) estão em [eparmedx.com](https://eparmedx.com/).
- **Treino.** O app combina dias disponíveis (2 a 7), experiência, tempo por sessão (15 a 120 min), equipamento, uma ou mais atividades aeróbicas (caminhada, esteira, bicicleta e elíptico) e objetivo. Com várias atividades aeróbicas, elas se alternam na semana e as sessões longas são divididas entre duas delas. Nas sessões de 60 min ou mais, a parte de força cresce com exercícios acessórios até cerca de 55 min, e o restante vira bloco aeróbico. Com 7 dias, o domingo é de recuperação ativa leve. As metas populacionais aparecem na tela Treino. O plano inicial é ajustado à disponibilidade declarada e pode ficar abaixo da referência semanal. [OMS, atividade física](https://www.who.int/publications/i/item/9789240015128) · [ACSM, treinamento resistido em adultos saudáveis](https://pubmed.ncbi.nlm.nih.gov/41843416/)
- **Alimentação.** As ideias de refeições partem da preferência alimentar e do tempo de preparo. Elas privilegiam a variedade e alimentos in natura ou minimamente processados. As quantidades e as necessidades clínicas requerem avaliação individual. [Guia Alimentar brasileiro](https://www.gov.br/saude/pt-br/assuntos/saude-brasil/publicacoes-para-promocao-a-saude/guia_alimentar_populacao_brasileira_2ed.pdf/view) · [OMS, alimentação saudável](https://www.who.int/health-topics/healthy-diet/)
