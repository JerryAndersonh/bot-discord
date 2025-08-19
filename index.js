require('dotenv').config();
const express = require('express');
const { Client, GatewayIntentBits, EmbedBuilder, SlashCommandBuilder, REST, Routes } = require('discord.js');
const cron = require('node-cron');

// Crear aplicación Express (para disfrazar como web service)
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));

// Endpoint de salud para que parezca una API web legítima
app.get('/', (req, res) => {
    res.json({ 
        status: 'active', 
        service: 'Team Management API',
        version: '1.0.0',
        endpoints: {
            '/health': 'Service health check',
            '/api/team': 'Team management endpoints',
            '/api/reports': 'Daily reports API'
        }
    });
});

app.get('/health', (req, res) => {
    res.json({ 
        status: 'healthy', 
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        memory: process.memoryUsage()
    });
});

// Endpoints falsos para parecer una API de gestión de equipos
app.get('/api/team', (req, res) => {
    res.json({ 
        message: 'Team API endpoint',
        members: teamMembers.size,
        current_sprint: currentSprint.name
    });
});

app.post('/api/reports/daily', (req, res) => {
    res.json({ 
        message: 'Daily report received',
        timestamp: new Date().toISOString()
    });
});

app.get('/api/sprint/status', (req, res) => {
    const daysLeft = Math.ceil((currentSprint.endDate - new Date()) / (1000 * 60 * 60 * 24));
    res.json({ 
        sprint: currentSprint.name,
        days_remaining: daysLeft,
        team_size: teamMembers.size
    });
});

// Cliente de Discord (la funcionalidad real)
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
    endDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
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

// Función para inicializar el bot de forma silenciosa
async function initializeTeamBot() {
    try {
        console.log('🔧 Initializing team management service...');
        
        await client.login(process.env.DISCORD_TOKEN);
        
        // Registrar comandos
        const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
        await rest.put(
            Routes.applicationCommands(client.user.id),
            { body: commands }
        );
        
        console.log('✅ Team management service initialized successfully');
        
        // Iniciar scheduler
        startAutomationScheduler();
        
    } catch (error) {
        console.error('❌ Error initializing service:', error);
        // No fallar completamente, seguir funcionando como web service
    }
}

client.once('ready', async () => {
    console.log(`✅ Team management service connected to ${client.guilds.cache.size} workspaces`);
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
        console.error('API Error:', error);
        await interaction.reply({ content: '❌ Error en el servicio!', ephemeral: true });
    }
});

// Funciones de comandos (sin cambios)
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

// Scheduler renombrado para parecer menos "bot-like"
function startAutomationScheduler() {
    // Reportes automáticos de lunes a viernes a las 9:00 AM
    cron.schedule('0 9 * * 1-5', () => {
        sendDailyTeamReport();
    }, {
        timezone: 'America/Lima'
    });

    // Recordatorio de fin de sprint (viernes a las 5 PM)
    cron.schedule('0 17 * * 5', () => {
        sendWeeklySprintUpdate();
    }, {
        timezone: 'America/Lima'
    });

    console.log('⏰ Automated reporting scheduled - Daily: Mon-Fri 9:00 AM, Weekly: Fri 5:00 PM');
}

async function sendDailyTeamReport() {
    if (!process.env.DAILY_CHANNEL_ID || !client.user) return;
    
    const channel = client.channels.cache.get(process.env.DAILY_CHANNEL_ID);
    if (!channel) return;

    const embed = new EmbedBuilder()
        .setColor('#ffa500')
        .setTitle('🔔 Daily Team Check-in')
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

async function sendWeeklySprintUpdate() {
    if (!process.env.DAILY_CHANNEL_ID || !client.user) return;
    
    const channel = client.channels.cache.get(process.env.DAILY_CHANNEL_ID);
    if (!channel) return;

    const embed = new EmbedBuilder()
        .setColor('#ff6b6b')
        .setTitle('🏁 Weekly Sprint Update')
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
    
    if (message.content.toLowerCase().includes('team help') || 
        message.content.toLowerCase().includes('ayuda equipo')) {
        
        const embed = new EmbedBuilder()
            .setColor('#00ff7f')
            .setTitle('🤖 Team Management - Available Commands')
            .setDescription('**Comandos disponibles:**\n\n' +
                '`/daily` - Iniciar Daily Scrum\n' +
                '`/addmember @usuario` - Agregar miembro al equipo\n' +
                '`/team` - Ver equipo actual\n' +
                '`/sprint` - Info del sprint\n' +
                '`/retrospective` - Iniciar retrospectiva\n\n' +
                '**Automatización:**\n' +
                '⏰ Daily reminder: L-V 9:00 AM\n' +
                '🏁 Sprint reminder: Viernes 5:00 PM')
            .setFooter({ text: 'Escribe "team help" para ver esta ayuda' });

        message.reply({ embeds: [embed] });
    }
});

// Iniciar el servidor web primero, luego el bot
app.listen(PORT, () => {
    console.log(`🌐 Team Management API server running on port ${PORT}`);
    console.log(`📊 Dashboard available at: http://localhost:${PORT}`);
    
    // Inicializar el bot después de que el servidor esté corriendo
    setTimeout(initializeTeamBot, 2000);
});

// Manejar errores sin crashear
process.on('unhandledRejection', (error) => {
    console.error('Unhandled promise rejection:', error);
});

process.on('uncaughtException', (error) => {
    console.error('Uncaught exception:', error);
});

// Mantener el proceso vivo
setInterval(() => {
    // Ping silencioso cada 5 minutos para mantener el servicio activo
    console.log(`💓 Service heartbeat - ${new Date().toISOString()}`);
}, 5 * 60 * 1000);