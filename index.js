require('dotenv').config();

const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder
} = require('discord.js');

const db = require('./db');

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const commands = [

  new SlashCommandBuilder()
    .setName('saldo')
    .setDescription('Ver saldo'),

  new SlashCommandBuilder()
    .setName('crearpartido')
    .setDescription('Crear partido')
    .addStringOption(option =>
      option.setName('nombre')
        .setDescription('Nombre del partido')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('apostar')
    .setDescription('Apostar Crystal Coins')
    .addIntegerOption(option =>
      option.setName('partido')
        .setDescription('ID del partido')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('mercado')
        .setDescription('ganador')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('opcion')
        .setDescription('EquipoA / Empate / EquipoB')
        .setRequired(true)
    )
    .addIntegerOption(option =>
      option.setName('cantidad')
        .setDescription('Cantidad')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('resolver')
    .setDescription('Resolver apuestas')
    .addIntegerOption(option =>
      option.setName('partido')
        .setDescription('ID')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('mercado')
        .setDescription('Mercado')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('ganador')
        .setDescription('Opción ganadora')
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName('ranking')
    .setDescription('Ranking general')

].map(cmd => cmd.toJSON());

const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);

(async () => {
  await rest.put(
    Routes.applicationGuildCommands(
      process.env.CLIENT_ID,
      process.env.GUILD_ID
    ),
    { body: commands }
  );
})();

function ensureUser(user) {
  db.run(
    'INSERT OR IGNORE INTO users(discord_id, username) VALUES (?, ?)',
    [user.id, user.username]
  );
}

client.on('interactionCreate', async interaction => {

  if (!interaction.isChatInputCommand()) return;

  ensureUser(interaction.user);

  // SALDO
  if (interaction.commandName === 'saldo') {

    db.get(
      'SELECT coins FROM users WHERE discord_id = ?',
      [interaction.user.id],
      (err, row) => {
        interaction.reply(`💎 Tienes ${row.coins} Crystal Coins 💎`);
      }
    );
  }

  // CREAR PARTIDO
  if (interaction.commandName === 'crearpartido') {

    const nombre = interaction.options.getString('nombre');

    db.run(
      'INSERT INTO matches(name) VALUES (?)',
      [nombre],
      function () {
        interaction.reply(`⚽ Partido creado (#${this.lastID}): ${nombre}`);
      }
    );
  }

  // APOSTAR
  if (interaction.commandName === 'apostar') {

    const partido = interaction.options.getInteger('partido');
    const mercado = interaction.options.getString('mercado');
    const opcion = interaction.options.getString('opcion');
    const cantidad = interaction.options.getInteger('cantidad');

    db.get(
      'SELECT coins FROM users WHERE discord_id = ?',
      [interaction.user.id],
      (err, row) => {

        if (row.coins < cantidad) {
          return interaction.reply({
            content: 'No tienes suficientes Crystal Coins',
            ephemeral: true
          });
        }

        db.run(
          'UPDATE users SET coins = coins - ? WHERE discord_id = ?',
          [cantidad, interaction.user.id]
        );

        db.run(
          'INSERT INTO bets(discord_id, match_id, market, option_name, amount) VALUES (?, ?, ?, ?, ?)',
          [interaction.user.id, partido, mercado, opcion, cantidad]
        );

        interaction.reply(
          `🎯 Apostaste ${cantidad} Crystal Coins a ${opcion}`
        );
      }
    );
  }

  // RESOLVER
  if (interaction.commandName === 'resolver') {

    const partido = interaction.options.getInteger('partido');
    const mercado = interaction.options.getString('mercado');
    const ganador = interaction.options.getString('ganador');

    db.all(
      'SELECT * FROM bets WHERE match_id = ? AND market = ? AND option_name = ?',
      [partido, mercado, ganador],
      (err, rows) => {

        if (!rows.length) {
          return interaction.reply('Nadie acertó.');
        }

        rows.forEach(apuesta => {

          const premio = apuesta.amount * 2;

          db.run(
            'UPDATE users SET coins = coins + ? WHERE discord_id = ?',
            [premio, apuesta.discord_id]
          );

        });

        interaction.reply(
          `🏆 Resultado resuelto. Ganador: ${ganador}. Premio x2 pagado.`
        );
      }
    );
  }

  // RANKING
  if (interaction.commandName === 'ranking') {

    db.all(
      'SELECT username, coins FROM users ORDER BY coins DESC LIMIT 10',
      [],
      (err, rows) => {

        const texto = rows.map((user, i) =>
          `${i + 1}. ${user.username} - ${user.coins} Crystal Coins`
        ).join('\n');

        interaction.reply(`📈 Ranking:\n${texto}`);
      }
    );
  }

});

client.login(process.env.TOKEN);