// MESSAGES: private one-on-one conversations (messages.html).
// The database only returns conversations the signed-in member is part
// of, and new messages arrive live through Supabase Realtime.

(function () {
  const list = document.getElementById("conversation-list");

  if (!list) {
    return;
  }

  const emptyList = document.getElementById("conversation-empty");
  const status = document.getElementById("messages-status");
  const memberSelect = document.getElementById("new-message-member");
  const newForm = document.getElementById("new-message-form");
  const layout = document.querySelector(".messages-layout");
  const placeholder = document.getElementById("thread-placeholder");
  const thread = document.getElementById("thread");
  const threadTitle = document.getElementById("thread-title");
  const messageList = document.getElementById("message-list");
  const messageForm = document.getElementById("message-form");
  const messageInput = document.getElementById("message-input");
  const sendButton = document.getElementById("message-send");

  let me = null;
  let members = {};
  let conversations = [];
  let activeId = null;
  let sending = false;
  const shownMessages = new Set();

  // The newest 500 messages of a conversation, oldest first
  async function fetchThread(conversationId) {
    const { data, error } = await _supabase
      .from("ceoxb_direct_messages")
      .select("id, conversation_id, sender_id, body, created_at, deleted_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(500);

    return { data: data ? data.reverse() : null, error: error };
  }

  function setStatus(message) {
    status.textContent = message;
  }

  function memberName(id) {
    const member = members[id];
    return member && member.name ? member.name : "A member";
  }

  function otherMember(conversation) {
    return conversation.member_a === me.id
      ? conversation.member_b
      : conversation.member_a;
  }

  function formatTime(value) {
    const date = new Date(value);
    const sameDay = date.toDateString() === new Date().toDateString();

    return sameDay
      ? date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
      : date.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
        ", " + date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }

  function friendlyError(error) {
    if (error && error.code === "RL003") {
      return error.message;
    }
    return "Please try again.";
  }

  async function loadMembers() {
    const { data, error } = await _supabase
      .from("profiles")
      .select("id, name, company")
      .order("name");

    if (error) {
      setStatus("Unable to load members. Please refresh the page.");
      return;
    }

    members = {};
    data.forEach(function (member) {
      members[member.id] = member;
    });

    data
      .filter(function (member) { return member.id !== me.id; })
      .forEach(function (member) {
        const option = document.createElement("option");
        option.value = member.id;
        option.textContent = [member.name || "A member", member.company]
          .filter(Boolean).join(" · ");
        memberSelect.appendChild(option);
      });
  }

  async function loadConversations() {
    const { data, error } = await _supabase
      .from("ceoxb_conversations")
      .select("id, member_a, member_b, last_message_at")
      .order("last_message_at", { ascending: false, nullsFirst: false });

    if (error) {
      setStatus("Unable to load your conversations. Please refresh the page.");
      return;
    }

    // When I cleared each conversation (only my own times are visible)
    const { data: cleared } = await _supabase.rpc("ceoxb_my_cleared_conversations");
    const clearedAt = {};
    (cleared || []).forEach(function (row) {
      clearedAt[row.conversation_id] = row.cleared_at;
    });

    conversations = data.map(function (conversation) {
      return Object.assign(conversation, {
        preview: "",
        unread: 0,
        cleared_at: clearedAt[conversation.id] || null
      });
    });

    // Last message and unread count for each conversation
    if (conversations.length > 0) {
      const { data: recent } = await _supabase
        .from("ceoxb_direct_messages")
        .select("conversation_id, sender_id, body, read_at, created_at, deleted_at")
        .in("conversation_id", conversations.map(function (c) { return c.id; }))
        .order("created_at", { ascending: false })
        .limit(500);

      (recent || []).forEach(function (message) {
        const conversation = conversations.find(function (c) {
          return c.id === message.conversation_id;
        });

        if (!conversation) {
          return;
        }

        if (!conversation.preview) {
          conversation.preview = message.deleted_at
            ? "Message deleted"
            : (message.sender_id === me.id ? "You: " : "") + message.body;
        }

        if (message.sender_id !== me.id && !message.read_at && !message.deleted_at) {
          conversation.unread += 1;
        }
      });
    }

    renderConversations();
  }

  function renderConversations() {
    list.replaceChildren();

    // Hide empty or cleared conversations, except the one that's open
    const visible = conversations.filter(function (conversation) {
      const hasNewMessages = conversation.last_message_at &&
        (!conversation.cleared_at ||
          new Date(conversation.last_message_at) > new Date(conversation.cleared_at));
      return hasNewMessages || conversation.id === activeId;
    });

    emptyList.hidden = visible.length > 0;

    visible.forEach(function (conversation) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "messages-conversation";

      if (conversation.id === activeId) {
        button.setAttribute("aria-current", "true");
      }

      const name = document.createElement("strong");
      name.textContent = memberName(otherMember(conversation));

      const preview = document.createElement("span");
      preview.className = "messages-preview";
      preview.textContent = conversation.preview || "No messages yet";

      button.append(name, preview);

      if (conversation.unread > 0 && conversation.id !== activeId) {
        const badge = document.createElement("span");
        badge.className = "messages-unread";
        badge.textContent = conversation.unread;
        badge.setAttribute("aria-label", conversation.unread + " unread");
        button.appendChild(badge);
      }

      button.addEventListener("click", function () {
        openConversation(conversation.id);
      });

      item.appendChild(button);
      list.appendChild(item);
    });
  }

  function addMessage(message) {
    if (shownMessages.has(message.id)) {
      return;
    }

    shownMessages.add(message.id);

    const mine = message.sender_id === me.id;
    const item = document.createElement("li");
    item.className = "messages-message" + (mine ? " mine" : "");
    item.dataset.id = message.id;

    const body = document.createElement("p");
    body.textContent = message.body;

    const time = document.createElement("span");
    time.className = "messages-time";
    time.textContent = (mine ? "You · " : memberName(message.sender_id) + " · ") +
      formatTime(message.created_at);

    item.append(body, time);

    if (message.deleted_at) {
      showDeleted(item);
    } else if (mine) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "messages-delete";
      remove.textContent = "Delete";
      remove.setAttribute("aria-label", "Delete this message");
      remove.addEventListener("click", function () {
        deleteMessage(message.id, item, remove);
      });
      item.appendChild(remove);
    }

    messageList.appendChild(item);
    messageList.scrollTop = messageList.scrollHeight;
  }

  // Replaces a message's text with "Message deleted"
  function showDeleted(item) {
    item.classList.add("deleted");
    item.querySelector("p").textContent = "Message deleted";

    const remove = item.querySelector(".messages-delete");
    if (remove) remove.remove();
  }

  async function deleteMessage(messageId, item, button) {
    if (!window.confirm("Delete this message for everyone?")) {
      return;
    }

    button.disabled = true;

    const { error } = await _supabase.rpc("ceoxb_delete_message", { mid: messageId });

    if (error) {
      button.disabled = false;
      setStatus("Unable to delete this message. Please try again.");
      return;
    }

    setStatus("");
    showDeleted(item);
    loadConversations();
  }

  function refreshNavBadge() {
    if (typeof updateUnreadBadge === "function") {
      updateUnreadBadge();
    }
  }

  // Only counts as read while the page is actually visible
  async function markRead(conversationId) {
    if (document.hidden) {
      return;
    }

    const { error } = await _supabase.rpc("ceoxb_mark_conversation_read", {
      cid: conversationId
    });

    if (error) {
      return;
    }

    const conversation = conversations.find(function (c) {
      return c.id === conversationId;
    });

    if (conversation) {
      conversation.unread = 0;
    }

    refreshNavBadge();
  }

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && activeId) {
      markRead(activeId);
    }
  });

  async function openConversation(conversationId) {
    const conversation = conversations.find(function (c) {
      return c.id === conversationId;
    });

    if (!conversation) {
      return;
    }

    activeId = conversationId;
    shownMessages.clear();
    messageList.replaceChildren();
    threadTitle.textContent = memberName(otherMember(conversation));
    placeholder.hidden = true;
    thread.hidden = false;
    layout.classList.add("showing-thread");
    renderConversations();

    const { data, error } = await fetchThread(conversationId);

    // Another conversation was opened while this one was loading
    if (activeId !== conversationId) {
      return;
    }

    if (error) {
      setStatus("Unable to load this conversation. Please try again.");
      return;
    }

    const early = messageList.querySelectorAll(".messages-message").length > 0;

    if (data.length === 0 && !early) {
      const empty = document.createElement("li");
      empty.className = "messages-empty";
      empty.id = "thread-empty";
      empty.textContent = "No messages yet. Say hello!";
      messageList.appendChild(empty);
    }

    data.forEach(addMessage);

    // A live message may have arrived while the history was loading:
    // put everything back in time order
    if (early) {
      Array.from(messageList.children)
        .sort(function (a, b) { return Number(a.dataset.id) - Number(b.dataset.id); })
        .forEach(function (item) { messageList.appendChild(item); });
      messageList.scrollTop = messageList.scrollHeight;
    }

    markRead(conversationId);
    messageInput.focus();
  }

  async function startConversation(memberId) {
    if (memberId === me.id) {
      return;
    }

    if (!memberId || !members[memberId]) {
      setStatus("That member isn't available.");
      return;
    }

    const { data: conversationId, error } = await _supabase.rpc(
      "ceoxb_start_conversation",
      { other: memberId }
    );

    if (error || !conversationId) {
      setStatus("Unable to start this conversation. " + friendlyError(error));
      return;
    }

    setStatus("");

    if (!conversations.some(function (c) { return c.id === conversationId; })) {
      await loadConversations();
    }

    openConversation(conversationId);
  }

  newForm.addEventListener("submit", function (event) {
    event.preventDefault();
    startConversation(memberSelect.value);
  });

  messageForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const text = messageInput.value.trim();

    // Ignore a second press while the first message is still sending
    if (!text || !activeId || sending) {
      return;
    }

    sending = true;
    sendButton.disabled = true;

    const { data, error } = await _supabase
      .from("ceoxb_direct_messages")
      .insert({ conversation_id: activeId, body: text })
      .select("id, conversation_id, sender_id, body, created_at, deleted_at")
      .single();

    sending = false;
    sendButton.disabled = false;

    if (error) {
      setStatus("Unable to send your message. " + friendlyError(error));
      return;
    }

    setStatus("");
    messageInput.value = "";

    const empty = document.getElementById("thread-empty");
    if (empty) empty.remove();

    addMessage(data);

    const conversation = conversations.find(function (c) { return c.id === activeId; });
    if (conversation) {
      conversation.preview = "You: " + data.body;
      conversation.last_message_at = data.created_at;
      conversations.sort(function (a, b) {
        return new Date(b.last_message_at || 0) - new Date(a.last_message_at || 0);
      });
      renderConversations();
    }

    messageInput.focus();
  });

  // Enter sends, Shift+Enter adds a new line
  messageInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      messageForm.requestSubmit();
    }
  });

  document.getElementById("thread-back").addEventListener("click", function () {
    layout.classList.remove("showing-thread");
  });

  // Clear conversation: hides it from my view only
  document.getElementById("thread-clear").addEventListener("click", async function () {
    if (!activeId || !window.confirm(
      "Clear this conversation? It will be removed from your view only; " +
      "the other person keeps their copy.")) {
      return;
    }

    const { error } = await _supabase.rpc("ceoxb_clear_conversation", { cid: activeId });

    if (error) {
      setStatus("Unable to clear this conversation. Please try again.");
      return;
    }

    setStatus("Conversation cleared.");
    activeId = null;
    shownMessages.clear();
    messageList.replaceChildren();
    thread.hidden = true;
    placeholder.hidden = false;
    layout.classList.remove("showing-thread");
    await loadConversations();
    refreshNavBadge();
  });

  // A message was deleted by its sender (live update)
  function handleUpdate(message) {
    if (!message.deleted_at) {
      return;
    }

    const item = messageList.querySelector('[data-id="' + Number(message.id) + '"]');
    if (item) showDeleted(item);

    loadConversations();
  }

  // A new message arrived (live update or polling fallback)
  async function handleIncoming(message) {
    if (message.conversation_id === activeId) {
      const empty = document.getElementById("thread-empty");
      if (empty) empty.remove();

      addMessage(message);

      if (message.sender_id !== me.id) {
        markRead(activeId);
      }
    }

    await loadConversations();
    refreshNavBadge();
  }

  function listenForMessages() {
    let live = false;

    _supabase
      .channel("direct-messages")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "ceoxb_direct_messages" },
        function (payload) {
          handleIncoming(payload.new);
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "ceoxb_direct_messages" },
        function (payload) {
          handleUpdate(payload.new);
        }
      )
      .subscribe(function (state) {
        live = state === "SUBSCRIBED";
      });

    // If live updates aren't connected, check for new messages regularly
    setInterval(async function () {
      if (live || document.hidden) {
        return;
      }

      await loadConversations();

      if (activeId) {
        const { data } = await fetchThread(activeId);

        (data || []).forEach(function (message) {
          if (!shownMessages.has(message.id)) {
            handleIncoming(message);
          } else if (message.deleted_at) {
            const shown = messageList.querySelector('[data-id="' + Number(message.id) + '"]');
            if (shown && !shown.classList.contains("deleted")) {
              handleUpdate(message);
            }
          }
        });
      }
    }, 15000);
  }

  (async function () {
    me = await getCurrentUser();

    if (!me) {
      return;
    }

    await loadMembers();
    await loadConversations();
    listenForMessages();

    // Opened from a member's profile: messages.html?member=<id>
    const requested = new URLSearchParams(window.location.search).get("member");

    if (requested) {
      startConversation(requested);
    }
  })();
})();
