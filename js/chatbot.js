// Cache DOM elements - will be populated after DOM is ready
let chatbot = null;
let chatbotToggle = null;
let chatbotPanel = null;
let chatbotClose = null;
let chatbotForm = null;
let chatbotInput = null;
let chatbotMessages = null;
let chatbotSend = null;

const conversation = [];
let chatbotProfile = null;

function setChatbotOpen(isOpen) {
  chatbotPanel.classList.toggle('hidden', !isOpen);
  chatbotToggle.setAttribute('aria-expanded', String(isOpen));

  if (isOpen) {
    chatbotInput.focus();
  }
}

function addMessage(text, type) {
  const lastMessage = chatbotMessages.lastElementChild;
  if (
    type === 'bot-message' &&
    lastMessage &&
    !lastMessage.classList.contains('loading-message') &&
    lastMessage.querySelector('.chat-content')?.textContent.trim() === text.trim()
  ) {
    return lastMessage;
  }

  const message = document.createElement('div');
  message.className = `chat-message ${type}`;

  const isUser = type.includes('user-message');
  const isLoading = type.includes('loading-message');

  // Avatar
  const avatar = document.createElement('div');
  avatar.className = 'chat-avatar';
  avatar.textContent = isUser ? 'T' : 'E'; // T for Tú, E for Entrena

  // Content wrapper
  const content = document.createElement('div');
  content.className = 'chat-content';

  if (isLoading) {
    content.innerHTML = '<div class="loading-dots"><span></span><span></span><span></span></div>';
  } else {
    content.textContent = text;
  }

  if (isUser) {
    message.appendChild(content);
    message.appendChild(avatar);
  } else {
    message.appendChild(avatar);
    message.appendChild(content);
  }

  chatbotMessages.appendChild(message);
  chatbotMessages.scrollTop = chatbotMessages.scrollHeight;
  return message;
}

function normalizeText(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

async function loadChatbotProfile() {
  const user = getChatbotUser();
  if (!user) {
    chatbotProfile = null;
    return null;
  }

  try {
    const response = await window.apiFetch(`${window.API_BASE_URL || 'http://localhost:5143'}/api/progress/${user.id}`);
    if (!response.ok) {
      chatbotProfile = null;
      return null;
    }
    const data = await response.json();
    const storedGoal = JSON.parse(localStorage.getItem(`entrena-goal-${user.id}`) || 'null');
    chatbotProfile = { summary: data.summary, goal: storedGoal };
    return chatbotProfile;
  } catch {
    chatbotProfile = null;
    return null;
  }
}

function getChatbotUser() {
  try {
    return JSON.parse(localStorage.getItem('entrena-user'));
  } catch {
    return null;
  }
}

function getPersonalizedGuidance() {
  if (!chatbotProfile?.summary) return '';
  const summary = chatbotProfile.summary;
  const levelNumber = Number(summary.level) || 1;
  const level = levelNumber <= 1
    ? 'principiante'
    : levelNumber <= 3 ? 'intermedio' : 'avanzado';
  const goal = chatbotProfile.goal?.type === 'exercises'
    ? `Tu meta actual es completar ${chatbotProfile.goal.target} ejercicios.`
    : chatbotProfile.goal?.type === 'minutes'
      ? `Tu meta actual es acumular ${chatbotProfile.goal.target} minutos.`
      : '';
  const progress = `Has acumulado ${summary.totalMinutes || 0} minutos, ${summary.completedExercises || 0} ejercicios y ${summary.totalPoints || 0} puntos.`;
  return `\n\nNivel recomendado: ${level}. ${goal} ${progress}`.trim();
}

function routineReply(text) {
  const normalizedText = normalizeText(text);
  const previousRoutines = conversation.filter(
    (message) => message.role === 'assistant' && message.content.startsWith('Rutina')
  ).length;

  if (normalizedText.includes('pierna') || normalizedText.includes('piernas')) {
    const legRoutines = [
      `Rutina de pierna:
1. Sentadillas - 3 series x 12 reps
2. Extensión de cadera - 3 series x 12 reps
3. Elevación de talones - 3 series x 15 reps

Descansa 60 segundos entre series y mantén un ritmo controlado.`,
      `Rutina alternativa de pierna:
1. Sentadillas - 4 series x 10 reps
2. Elevación de talones - 4 series x 15 reps
3. Estiramiento de cuádriceps - 3 series x 20 reps

Haz los movimientos sin rebotes y ajusta las repeticiones a tu nivel.`
    ];
    return legRoutines[previousRoutines % legRoutines.length] + getPersonalizedGuidance();
  }

  if (normalizedText.includes('abdomen') || normalizedText.includes('core')) {
    return `Rutina de abdomen:
1. Plancha abdominal - 3 series x 20 reps
2. Sentadillas - 3 series x 10 reps
3. Extensión de cadera - 3 series x 12 reps

Mantén el abdomen activo y detente si aparece dolor lumbar.${getPersonalizedGuidance()}`;
  }

  if (
    normalizedText.includes('brazo') ||
    normalizedText.includes('tren superior') ||
    normalizedText.includes('parte superior')
  ) {
    return `Rutina de tren superior:
1. Flexiones de pared - 3 series x 10 reps
2. Círculos de brazos - 3 series x 12 reps
3. Elevación de hombros - 3 series x 12 reps

Mantén los hombros relajados y controla cada movimiento.${getPersonalizedGuidance()}`;
  }

  const fullBodyRoutines = [
    `Rutina de cuerpo completo:
1. Sentadillas - 3 series x 12 reps
2. Flexiones de pared - 3 series x 10 reps
3. Plancha abdominal - 3 series x 20 reps

Ajusta el volumen según tu nivel y detente si aparece dolor.`,
    `Rutina alternativa de cuerpo completo:
1. Extensión de cadera - 3 series x 12 reps
2. Círculos de brazos - 3 series x 15 reps
3. Elevación de talones - 3 series x 15 reps

Descansa 60 segundos entre series y realiza cada movimiento de forma controlada.`
  ];
  return fullBodyRoutines[previousRoutines % fullBodyRoutines.length] + getPersonalizedGuidance();
}

function fallbackReply(message) {
  const text = normalizeText(message);

  if (text.includes('hola') || text.includes('buenos dias') || text.includes('buenas tardes')) {
    return 'Hola, soy tu asistente. Puedo ayudarte con rutinas, calentamientos, hábitos saludables y ejercicios seguros.';
  }

  if (text.includes('calent') || text.includes('estira')) {
    return 'Antes de entrenar, realiza 5 minutos de movilidad: círculos con hombros, rotaciones suaves de cadera y sentadillas sin peso. Párate si aparece dolor.';
  }

  if (text.includes('rutina') || text.includes('ejercicio') || text.includes('otra') || text.includes('diferente')) {
    return routineReply(message);
  }

  if (text.includes('hoy') || text.includes('progreso') || text.includes('recomiendas')) {
    const guidance = getPersonalizedGuidance();
    return guidance
      ? `Según tu progreso, te recomiendo una rutina de cuerpo completo de intensidad moderada. Completa los ejercicios con técnica controlada y deja un día de recuperación si sientes fatiga.${guidance}`
      : 'Te recomiendo una rutina de cuerpo completo de intensidad moderada. Completa los ejercicios con técnica controlada y deja un día de recuperación si sientes fatiga.';
  }

  if (text.includes('dolor') || text.includes('lesion')) {
    return 'Detén el ejercicio ante dolor intenso o agudo. Si persiste, consulta a un profesional médico o de rehabilitación antes de continuar.';
  }

  if (text.includes('habito') || text.includes('agua') || text.includes('sueno') || text.includes('descanso')) {
    return 'Comienza con hábitos pequeños y constantes: establece horarios para dormir, hidratarte y realizar actividad física. Procura descansar adecuadamente y registra tu progreso.';
  }

  return 'Puedo ayudarte con rutinas, calentamientos, hábitos saludables y ejecución de ejercicios. También recomiendo consultar a un profesional para objetivos médicos o lesiones específicas.';
}

function cleanReply(reply) {
  const paragraphs = reply
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  const uniqueParagraphs = [];

  paragraphs.forEach((paragraph) => {
    if (!uniqueParagraphs.includes(paragraph)) {
      uniqueParagraphs.push(paragraph);
    }
  });

  return uniqueParagraphs.join('\n\n');
}

async function askAI(message) {
  // Si la clave Gemini no está configurada, usamos el fallback local
  if (!window.GEMINI_API_KEY) {
    return fallbackReply(message);
  }

  const apiUrl = `https://generativelanguage.googleapis.com/v1/models/gemini-3.5-flash:streamGenerateContent?key=${window.GEMINI_API_KEY}`;
  
  const requestBody = {
    contents: [
      {"role": "user", "parts": [{"text": message}]}
    ],
    generationConfig: {
      "temperature": 0.7,
      "maxOutputTokens": 1024
    }
  };

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Error de la API Gemini:", errorText);
      return fallbackReply(message);
    }

    // Leer toda la respuesta como texto primero
    const responseText = await response.text();
    console.log("Gemini raw response:", responseText.substring(0, 500));
    
    // Intentar parsear como JSON (puede ser objeto único o array)
    try {
      const parsed = JSON.parse(responseText);
      // La API puede devolver un array [{...}] o un objeto único {...}
      const items = Array.isArray(parsed) ? parsed : [parsed];
      let fullText = '';
      for (const data of items) {
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          fullText += text;
        }
      }
      if (fullText) {
        console.log("Gemini extracted text:", fullText);
        return fullText;
      }
    } catch (e) {
      console.warn("No es JSON válido:", e.message);
    }

    // Fallback: intentar formato SSE (data: ...)
    const sseParts = responseText.split('\n\n').filter(p => p.startsWith('data:'));
    if (sseParts.length > 0) {
      let fullText = '';
      for (const part of sseParts) {
        const jsonStr = part.substring(5).trim();
        if (jsonStr === '[DONE]') break;
        try {
          const chunk = JSON.parse(jsonStr);
          const text = chunk?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            fullText += text;
          }
        } catch (e) {
          // Ignorar líneas mal formadas
        }
      }
      if (fullText) {
        return fullText;
      }
    }

    // Fallback: intentar formato SSE (data: ...)
    const sseParts = responseText.split('\n\n').filter(p => p.startsWith('data:'));
    if (sseParts.length > 0) {
      let fullText = '';
      for (const part of sseParts) {
        const jsonStr = part.substring(5).trim();
        if (jsonStr === '[DONE]') break;
        try {
          const chunk = JSON.parse(jsonStr);
          const text = chunk?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            fullText += text;
          }
        } catch (e) {
          // Ignorar líneas mal formadas
        }
      }
      if (fullText) {
        return fullText;
      }
    }

    // Si todo falla, fallback local
    return fallbackReply(message);

  } catch (error) {
    console.error("Error en la llamada a Gemini:", error);
    return fallbackReply(message);
  }
}

// Initialize chatbot after DOM is ready
function initChatbot() {
  chatbot = document.getElementById('chatbot');
  chatbotToggle = document.getElementById('chatbot-toggle');
  chatbotPanel = document.getElementById('chatbot-panel');
  chatbotClose = document.getElementById('chatbot-close');
  chatbotForm = document.getElementById('chatbot-form');
  chatbotInput = document.getElementById('chatbot-input');
  chatbotMessages = document.getElementById('chatbot-messages');
  chatbotSend = chatbotForm?.querySelector('button[type="submit"]');

  // Null checks for chatbot elements
  if (chatbotToggle && chatbotPanel) {
    chatbotToggle.addEventListener('click', () => {
      setChatbotOpen(chatbotPanel.classList.contains('hidden'));
    });
  }

  if (chatbotClose) {
    chatbotClose.addEventListener('click', () => setChatbotOpen(false));
  }

  if (chatbotForm && chatbotInput && chatbotMessages) {
    chatbotForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const message = chatbotInput.value.trim();
      if (!message) return;

      // Quitar el saludo inicial cuando comienza la conversación para que
      // la respuesta del asistente quede visible y no parezca repetida.
      if (conversation.length === 0) {
        const welcomeMessage = chatbotMessages.querySelector('.bot-message:not(.loading-message)');
        if (welcomeMessage) welcomeMessage.remove();
      }

      addMessage(message, 'user-message');
      conversation.push({ role: 'user', content: message });
      chatbotInput.value = '';
      if (chatbotSend) chatbotSend.disabled = true;

      const loadingMessage = addMessage('Pensando...', 'bot-message loading-message');

      try {
        await loadChatbotProfile();
        const reply = await askAI(message);
        loadingMessage.remove();
        const msgEl = addMessage(reply, 'bot-message');
        conversation.push({ role: 'assistant', content: reply });

        // Detectar si la respuesta contiene una rutina y mostrar botón para guardarla
        if (window.routinesModule?.showSaveRoutineButton) {
          try {
            await window.routinesModule.showSaveRoutineButton(reply, msgEl);
          } catch (error) {
            console.error('Error al preparar la rutina del chatbot:', error);
          }
        }
      } catch (error) {
        console.error('Error al consultar el chatbot:', error);
        loadingMessage.remove();
        addMessage(fallbackReply(message), 'bot-message');
      } finally {
        if (chatbotSend) chatbotSend.disabled = false;
        chatbotInput.focus();
      }
    });
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initChatbot);
} else {
  initChatbot();
}

// Listen for login/logout events to reload preferences
window.addEventListener('user-authenticated', () => loadChatbotProfile());
