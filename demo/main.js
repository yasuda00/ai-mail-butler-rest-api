import { createApp, ref } from 'vue';
import { Chat } from '@ai-sdk/vue';
import { DefaultChatTransport } from 'ai';

createApp({
  setup() {
    const signedIn = ref(false), question = ref('What is the Acme renewal price in my work mailbox?'), source = ref(null), error = ref('');
    const citations = ref({});
    const chat = new Chat({
      transport:new DefaultChatTransport({api:'/api/fixture/chat'}),
      async onFinish({message, isAbort, isDisconnect, isError}) {
        if (isAbort || isDisconnect || isError) return;
        for (const part of message.parts) {
          if (part.type !== 'source-url') continue;
          const resolved = await resolveCitation(part).catch(() => null);
          const item = resolved?.messages.find(item => item.id === resolved.sourceId);
          if (item) citations.value[`${message.id}:${part.sourceId}`] = `${resolved.mailbox} — ${item.subject}`;
        }
      },
    });
    async function signIn() { const r = await fetch('/fixture-sign-in',{method:'POST'}); signedIn.value = r.ok; if (!r.ok) error.value = 'Sign-in failed'; }
    async function send() { source.value = null; await chat.sendMessage({text:question.value}); }
    async function resolveCitation(part) {
      // The stream can suggest a source ID, but only the server can authorize and label it.
      if (!/^[a-z0-9-]+$/.test(part.sourceId)) return null;
      const r = await fetch(`/api/fixture/source/${encodeURIComponent(part.sourceId)}`);
      return r.ok ? r.json() : null;
    }
    async function open(part) {
      const resolved = await resolveCitation(part).catch(() => null);
      if (!resolved) { error.value = 'Source unavailable'; return; }
      source.value = resolved;
    }
    return {signedIn,question,source,error,chat,citations,signIn,send,open};
  },
  template: `
    <main>
      <h1>Fixture mail assistant</h1>
      <button v-if="!signedIn" @click="signIn">Sign in as fixture reader</button>
      <section v-else>
        <form @submit.prevent="send">
          <label>Question <input v-model="question" size="60"></label>
          <button :disabled="chat.status === 'streaming' || chat.status === 'submitted'">Ask</button>
        </form>
        <div v-for="message in chat.messages" :key="message.id">
          <h2>{{ message.role }}</h2>
          <template v-for="(part,index) in message.parts" :key="index">
            <p v-if="part.type === 'text'">{{ part.text }}</p>
            <button v-else-if="part.type === 'source-url' && citations[message.id + ':' + part.sourceId]" @click="open(part)">
              {{ citations[message.id + ':' + part.sourceId] }}
            </button>
          </template>
        </div>
        <p v-if="chat.error">Unable to answer.</p>
        <article v-if="source">
          <h2>Thread: {{ source.thread }}</h2>
          <p>{{ source.mailbox }}</p>
          <section v-for="item in source.messages" :key="item.id">
            <h3>{{ item.subject }} <span v-if="item.id === source.sourceId">— supporting message</span></h3>
            <p>{{ item.body }}</p>
          </section>
        </article>
      </section>
      <p role="alert">{{ error }}</p>
    </main>`
}).mount('#app');