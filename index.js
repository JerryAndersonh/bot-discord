require('dotenv').config();
const { Client, GatewayIntentBits, EmbedBuilder, SlashCommandBuilder, REST, Routes } = require('discord.js');
const cron = require('node-cron');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers
    ]
});

// Variables en memoria (sin base de datos)
let teamMembers = new Set();
let currentSprint = {
    name: 'Sprint 1',
    startDate: new Date(),
    endDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) // 2 semanas
};

// Comandos slash
const commands = [
    new SlashCommandBuilder()
        .setName('daily')
        .setDescription('Inicia el Daily Scrum'),
    
    new SlashCommandBuilder()
        .setName('addmember')
        .setDescription('Agregar miembro al equipo')
        .addUserOption(option =>
            option.setName('user')
                .setDescription('Usuario a agregar')
                .setRequired(true)),
    
    new SlashCommandBuilder()
        .setName('team')
        .setDescription('Ver miembros del equipo'),
    
    new SlashCommandBuilder()
        .setName('sprint')
        .setDescription('Info del sprint actual'),
    
    new SlashCommandBuilder()
        .setName('retrospective')
        .setDescription('Iniciar retrospectiva del sprint')
].map(command => command.toJSON());

client.once('ready', async () => {
    console.log(`✅ ${client.user.tag} está online!`);
    
    // Registrar comandos
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
    try {
        await rest.put(
            Routes.applicationCommands(client.user.id),
            { body: commands }
        );
        console.log('✅ Comandos registrados globalmente');
    } catch (error) {
        console.error('❌ Error registrando comandos:', error);
    }
    
    // Iniciar scheduler
    startDailyScheduler();
});

// Manejar comandos
client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const { commandName } = interaction;

    try {
        switch (commandName) {
            case 'daily':
                await handleDailyCommand(interaction);
                break;
            case 'addmember':
                await handleAddMemberCommand(interaction);
                break;
            case 'team':
                await handleTeamCommand(interaction);
                break;
            case 'sprint':
                await handleSprintCommand(interaction);
                break;
            case 'retrospective':
                await handleRetrospectiveCommand(interaction);
                break;
        }
    } catch (error) {
        console.error(error);
        await interaction.reply({ content: '❌ Error al ejecutar comando!', ephemeral: true });
    }
});

// Funciones de comandos
async function handleDailyCommand(interaction) {
    const embed = new EmbedBuilder()
        .setColor('#0099ff')
        .setTitle('🌅 Daily Scrum - ¡Es hora!')
        .setDescription('**Formato para tu actualización:**\n\n' +
            '🎯 **¿Qué hice ayer?**\n' +
            '• [Describe las tareas completadas]\n\n' +
            '📋 **¿Qué haré hoy?**\n' +
            '• [Plan para el día actual]\n\n' +
            '🚧 **¿Algún impedimento?**\n' +
            '• [Obstáculos o bloqueos]')
        .setFooter({ text: 'Respondan en este canal con su actualización' })
        .setTimestamp();

    await interaction.reply({ embeds: [embed] });

    // Mencionar miembros del equipo
    if (teamMembers.size > 0) {
        const mentions = Array.from(teamMembers).map(id => `<@${id}>`).join(' ');
        await interaction.followUp(`📢 ${mentions} - ¡Hora del Daily Scrum!`);
    }
}

async function handleAddMemberCommand(interaction) {
    const user = interaction.options.getUser('user');
    
    if (teamMembers.has(user.id)) {
        await interaction.reply(`⚠️ ${user.username} ya está en el equipo Scrum.`);
        return;
    }
    
    teamMembers.add(user.id);
    await interaction.reply(`✅ ${user.username} agregado al equipo Scrum! Total: ${teamMembers.size} miembros`);
}

async function handleTeamCommand(interaction) {
    if (teamMembers.size === 0) {
        await interaction.reply('📭 No hay miembros en el equipo. Usa `/addmember` para agregar.');
        return;
    }

    const mentions = Array.from(teamMembers).map(id => `<@${id}>`).join('\n');
    const embed = new EmbedBuilder()
        .setColor('#00ff00')
        .setTitle('👥 Equipo Scrum')
        .setDescription(mentions)
        .setFooter({ text: `Total: ${teamMembers.size} miembros` })
        .setTimestamp();

    await interaction.reply({ embeds: [embed] });
}

async function handleSprintCommand(interaction) {
    const daysLeft = Math.ceil((currentSprint.endDate - new Date()) / (1000 * 60 * 60 * 24));
    const totalDays = Math.ceil((currentSprint.endDate - currentSprint.startDate) / (1000 * 60 * 60 * 24));
    const progress = Math.max(0, Math.min(100, ((totalDays - daysLeft) / totalDays) * 100));

    const embed = new EmbedBuilder()
        .setColor('#ff9900')
        .setTitle(`🏃‍♂️ ${currentSprint.name}`)
        .addFields(
            { name: '📅 Inicio', value: currentSprint.startDate.toLocaleDateString('es-ES'), inline: true },
            { name: '🏁 Fin', value: currentSprint.endDate.toLocaleDateString('es-ES'), inline: true },
            { name: '⏳ Días restantes', value: `${daysLeft} días`, inline: true },
            { name: '📊 Progreso', value: `${progress.toFixed(0)}%`, inline: false }
        )
        .setTimestamp();

    await interaction.reply({ embeds: [embed] });
}

async function handleRetrospectiveCommand(interaction) {
    const embed = new EmbedBuilder()
        .setColor('#9932cc')
        .setTitle('🔄 Retrospectiva del Sprint')
        .setDescription('**Reflexionemos sobre nuestro sprint:**\n\n' +
            '✅ **¿Qué salió bien?**\n' +
            '• [Cosas que funcionaron]\n\n' +
            '❌ **¿Qué podemos mejorar?**\n' +
            '• [Áreas de mejora]\n\n' +
            '💡 **¿Qué acciones tomaremos?**\n' +
            '• [Compromisos para el próximo sprint]')
        .setFooter({ text: 'Cada miembro comparte su perspectiva' })
        .setTimestamp();

    await interaction.reply({ embeds: [embed] });

    if (teamMembers.size > 0) {
        const mentions = Array.from(teamMembers).map(id => `<@${id}>`).join(' ');
        await interaction.followUp(`🤔 ${mentions} - ¡Hora de la retrospectiva!`);
    }
}

// Scheduler para Daily automático
function startDailyScheduler() {
    // Daily automático de lunes a viernes a las 9:00 AM (hora de Lima)
    cron.schedule('0 9 * * 1-5', () => {
        sendAutoDailyReminder();
    }, {
        timezone: 'America/Lima'
    });

    // Recordatorio de fin de sprint (viernes a las 5 PM)
    cron.schedule('0 17 * * 5', () => {
        sendSprintEndReminder();
    }, {
        timezone: 'America/Lima'
    });

    console.log('⏰ Scheduler iniciado - Daily: L-V 9:00 AM, Sprint reminder: V 5:00 PM');
}

async function sendAutoDailyReminder() {
    if (!process.env.DAILY_CHANNEL_ID) return;
    
    const channel = client.channels.cache.get(process.env.DAILY_CHANNEL_ID);
    if (!channel) return;

    const embed = new EmbedBuilder()
        .setColor('#ffa500')
        .setTitle('🔔 Recordatorio Automático: Daily Scrum')
        .setDescription('¡Buenos días equipo! Es hora de compartir nuestro Daily Scrum.\n\n' +
            '**Recuerden el formato:**\n' +
            '🎯 ¿Qué hice ayer?\n' +
            '📋 ¿Qué haré hoy?\n' +
            '🚧 ¿Algún impedimento?')
        .setTimestamp();

    await channel.send({ embeds: [embed] });

    if (teamMembers.size > 0) {
        const mentions = Array.from(teamMembers).map(id => `<@${id}>`).join(' ');
        await channel.send(`☕ ${mentions} - ¡Daily time!`);
    }
}

async function sendSprintEndReminder() {
    if (!process.env.DAILY_CHANNEL_ID) return;
    
    const channel = client.channels.cache.get(process.env.DAILY_CHANNEL_ID);
    if (!channel) return;

    const embed = new EmbedBuilder()
        .setColor('#ff6b6b')
        .setTitle('🏁 Recordatorio: Fin de Sprint')
        .setDescription('¡El sprint está por terminar! Es buen momento para:\n\n' +
            '📋 Revisar tareas pendientes\n' +
            '🔄 Planear la retrospectiva\n' +
            '📊 Preparar el sprint review')
        .setTimestamp();

    await channel.send({ embeds: [embed] });
}

// Comando de ayuda automático
client.on('messageCreate', message => {
    if (message.author.bot) return;
    
    if (message.content.toLowerCase().includes('scrumbot help') || 
        message.content.toLowerCase().includes('ayuda scrum')) {
        
        const embed = new EmbedBuilder()
            .setColor('#00ff7f')
            .setTitle('🤖 ScrumBot - Comandos Disponibles')
            .setDescription('**Comandos disponibles:**\n\n' +
                '`/daily` - Iniciar Daily Scrum\n' +
                '`/addmember @usuario` - Agregar miembro al equipo\n' +
                '`/team` - Ver equipo actual\n' +
                '`/sprint` - Info del sprint\n' +
                '`/retrospective` - Iniciar retrospectiva\n\n' +
                '**Automático:**\n' +
                '⏰ Daily reminder: L-V 9:00 AM\n' +
                '🏁 Sprint reminder: Viernes 5:00 PM')
            .setFooter({ text: 'Escribe "scrumbot help" para ver esta ayuda' });

        message.reply({ embeds: [embed] });
    }
});

// Iniciar bot
client.login(process.env.DISCORD_TOKEN);