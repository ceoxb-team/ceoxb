// ADMIN TOOLS (admin.html): Members, Announcements and Resources tabs.
// Everything here is admin-only in the database; admin.js already sends
// non-admins back to the dashboard.

(function () {
  const sections = document.querySelectorAll(".admin-sections a[data-panel]");

  if (sections.length === 0) {
    return;
  }

  const loaded = {};
  let me = null;

  function setStatus(id, message) {
    document.getElementById(id).textContent = message;
  }

  function formatDate(value) {
    if (!value) return "Never";
    return new Date(value).toLocaleDateString(undefined, {
      year: "numeric", month: "short", day: "numeric"
    });
  }

  // Our own database functions raise messages written for people; other
  // database errors get a plain explanation instead
  function errorText(error) {
    if (!error) return "Please try again.";
    if (error.code === "23514") return "Check the fields: something is too long or not allowed.";
    if (error.code === "42501" && error.message && !/permission denied/i.test(error.message)) {
      return error.message;
    }
    if (error.code === "22023") return error.message;
    return "Please try again.";
  }

  function makeButton(label, className, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
  }

  // ---------------- Section switching ----------------
  function showPanel(name) {
    const panels = ["applications", "members", "announcements", "resources"];
    const current = panels.includes(name) ? name : "applications";

    panels.forEach(function (panel) {
      document.getElementById("panel-" + panel).hidden = panel !== current;
    });

    sections.forEach(function (link) {
      if (link.dataset.panel === current) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });

    if (!loaded[current]) {
      loaded[current] = true;
      if (current === "members") loadMembers();
      if (current === "announcements") loadAnnouncements();
      if (current === "resources") loadResources();
    }
  }

  window.addEventListener("hashchange", function () {
    showPanel(window.location.hash.slice(1));
  });

  // ---------------- Members ----------------
  const roles = ["member", "facilitator", "admin", "expert"];

  async function loadMembers() {
    const list = document.getElementById("members-list");
    setStatus("members-status", "Loading members...");

    const { data, error } = await _supabase.rpc("ceoxb_admin_list_members");

    if (error) {
      setStatus("members-status", "Unable to load members. Please refresh the page.");
      return;
    }

    setStatus("members-status", "");
    list.replaceChildren();

    if (data.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 4;
      cell.textContent = "No approved members yet.";
      row.appendChild(cell);
      list.appendChild(row);
      return;
    }

    data.forEach(addMemberRow);
  }

  function addMemberRow(member) {
    const list = document.getElementById("members-list");
    const isMe = me && member.user_id === me.id;
    const row = document.createElement("tr");

    // Name and email
    const who = document.createElement("td");
    const name = document.createElement("strong");
    name.textContent = (member.name || "No name yet") + (isMe ? " (you)" : "");
    const email = document.createElement("span");
    email.className = "admin-member-email";
    email.textContent = member.email || "";
    who.append(name, email);

    // Role
    const roleCell = document.createElement("td");
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Role for " + (member.name || member.email));
    roles.forEach(function (role) {
      const option = document.createElement("option");
      option.value = role;
      option.textContent = role.charAt(0).toUpperCase() + role.slice(1);
      option.selected = role === member.role;
      select.appendChild(option);
    });
    select.disabled = isMe;
    select.addEventListener("change", function () {
      changeRole(member, select);
    });
    roleCell.appendChild(select);

    // Last sign-in
    const seen = document.createElement("td");
    seen.textContent = member.set_up
      ? formatDate(member.last_sign_in_at)
      : "Hasn't finished setting up";

    // Actions (buttons sit in a wrapper so the cell stays a normal table cell)
    const actionsCell = document.createElement("td");
    const actions = document.createElement("div");
    actions.className = "admin-member-actions";
    actionsCell.appendChild(actions);

    if (!isMe) {
      if (!member.set_up) {
        actions.appendChild(makeButton("Resend invite", "admin-decline", function (event) {
          resendInvite(member, event.currentTarget);
        }));
      }

      actions.appendChild(makeButton("Remove access", "admin-danger", function (event) {
        removeMember(member, event.currentTarget, row);
      }));
    }

    row.append(who, roleCell, seen, actionsCell);
    list.appendChild(row);
  }

  async function changeRole(member, select) {
    const label = member.name || member.email;
    const newRole = select.value;

    if (!window.confirm("Change " + label + "'s role to " + newRole + "?")) {
      select.value = member.role;
      return;
    }

    select.disabled = true;
    const { error } = await _supabase.rpc("ceoxb_admin_set_role", {
      target: member.user_id,
      new_role: newRole
    });
    select.disabled = false;

    if (error) {
      select.value = member.role;
      setStatus("members-status", "Unable to change the role: " + errorText(error));
      return;
    }

    member.role = newRole;
    setStatus("members-status", label + " is now " + newRole + ".");
  }

  async function resendInvite(member, button) {
    const label = member.name || member.email;

    if (!window.confirm("Send " + label + " a new email to set up their account?")) {
      return;
    }

    button.disabled = true;
    setStatus("members-status", "Sending...");

    const { error } = await _supabase.functions.invoke("admin-members", {
      body: { action: "resend_invite", userId: member.user_id }
    });

    if (error) {
      button.disabled = false;
      let message = "Please try again.";
      try {
        message = (await error.context.json()).error || message;
      } catch (ignored) {}
      setStatus("members-status", "Unable to resend: " + message);
      return;
    }

    // Stays disabled: the server allows one resend every 10 minutes
    setStatus("members-status", "A new set-up email was sent to " + member.email + ".");
  }

  async function removeMember(member, button, row) {
    const label = member.name || member.email;

    if (!window.confirm(
      "Remove " + label + "'s access? They'll be signed out of member pages " +
      "right away and removed from their cohort. To get access again, they'll " +
      "need to apply again.")) {
      return;
    }

    button.disabled = true;
    const { error } = await _supabase.rpc("ceoxb_admin_remove_member", {
      target: member.user_id
    });

    if (error) {
      button.disabled = false;
      setStatus("members-status", "Unable to remove access: " + errorText(error));
      return;
    }

    row.remove();
    setStatus("members-status", label + "'s access was removed.");
  }

  // ---------------- Shared editor for announcements and resources ----------------
  function setupEditor(options) {
    const form = document.getElementById(options.formId);
    const submit = document.getElementById(options.submitId);
    const cancel = document.getElementById(options.cancelId);
    const title = document.getElementById(options.titleId);
    let editingId = null;

    function reset() {
      editingId = null;
      form.reset();
      submit.textContent = options.createLabel;
      title.textContent = options.createTitle;
      cancel.hidden = true;
    }

    cancel.addEventListener("click", reset);

    form.addEventListener("submit", async function (event) {
      event.preventDefault();

      const values = options.read();
      if (!values) return;

      submit.disabled = true;
      const query = editingId
        ? _supabase.from(options.table).update(values).eq("id", editingId)
        : _supabase.from(options.table).insert(values);
      const { error } = await query;
      submit.disabled = false;

      if (error) {
        setStatus(options.statusId, "Unable to save: " + errorText(error));
        return;
      }

      setStatus(options.statusId, editingId ? "Saved." : options.createdMessage);
      reset();
      options.reload();
    });

    return {
      edit: function (item) {
        editingId = item.id;
        options.fill(item);
        submit.textContent = "Save changes";
        title.textContent = options.editTitle;
        cancel.hidden = false;
        form.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
  }

  async function deleteItem(table, id, statusId, question, reload) {
    if (!window.confirm(question)) return;

    const { error } = await _supabase.from(table).delete().eq("id", id);

    if (error) {
      setStatus(statusId, "Unable to delete: " + errorText(error));
      return;
    }

    setStatus(statusId, "Deleted.");
    reload();
  }

  // ---------------- Announcements ----------------
  const announcementEditor = setupEditor({
    table: "ceoxb_announcements",
    formId: "announcement-form",
    submitId: "announcement-submit",
    cancelId: "announcement-cancel",
    titleId: "announcement-form-title",
    statusId: "announcements-status",
    createLabel: "Post announcement",
    createTitle: "Post an announcement",
    editTitle: "Edit announcement",
    createdMessage: "Announcement posted. Members see it on their dashboard.",
    read: function () {
      const title = document.getElementById("announcement-title").value.trim();
      const body = document.getElementById("announcement-body").value.trim();
      if (!title || !body) {
        setStatus("announcements-status", "Add a title and a message.");
        return null;
      }
      return { title: title, body: body };
    },
    fill: function (item) {
      document.getElementById("announcement-title").value = item.title;
      document.getElementById("announcement-body").value = item.body;
    },
    reload: function () { loadAnnouncements(); }
  });

  async function loadAnnouncements() {
    const list = document.getElementById("announcements-list");
    const { data, error } = await _supabase
      .from("ceoxb_announcements")
      .select("id, title, body, created_at, updated_at")
      .order("created_at", { ascending: false });

    if (error) {
      setStatus("announcements-status", "Unable to load announcements. Please refresh the page.");
      return;
    }

    list.replaceChildren();

    if (data.length === 0) {
      const empty = document.createElement("p");
      empty.className = "admin-empty";
      empty.textContent = "No announcements yet.";
      list.appendChild(empty);
      return;
    }

    data.forEach(function (item) {
      const card = document.createElement("article");
      card.className = "dashboard-card admin-application";

      const heading = document.createElement("h2");
      heading.textContent = item.title;

      const body = document.createElement("p");
      body.className = "admin-announcement-body";
      body.textContent = item.body;

      const date = document.createElement("p");
      date.className = "admin-member-email";
      date.textContent = "Posted " + formatDate(item.created_at);

      const actions = document.createElement("div");
      actions.className = "admin-application-actions";
      actions.append(
        makeButton("Edit", "admin-decline", function () {
          announcementEditor.edit(item);
        }),
        makeButton("Delete", "admin-danger", function () {
          deleteItem("ceoxb_announcements", item.id, "announcements-status",
            "Delete the announcement \"" + item.title + "\"?", loadAnnouncements);
        })
      );

      card.append(heading, body, date, actions);
      list.appendChild(card);
    });
  }

  // ---------------- Resources ----------------
  function safeUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch (error) {
      return "";
    }
  }

  const resourceEditor = setupEditor({
    table: "ceoxb_resources",
    formId: "resource-form",
    submitId: "resource-submit",
    cancelId: "resource-cancel",
    titleId: "resource-form-title",
    statusId: "resources-status",
    createLabel: "Add resource",
    createTitle: "Add a learning resource",
    editTitle: "Edit resource",
    createdMessage: "Resource added. Members see it on the Learn page.",
    read: function () {
      const title = document.getElementById("resource-title").value.trim();
      const url = document.getElementById("resource-url").value.trim();
      if (!title || !safeUrl(url)) {
        setStatus("resources-status", "Add a title and a link that starts with https://.");
        return null;
      }
      return {
        title: title,
        url: url,
        category: document.getElementById("resource-category").value,
        description: document.getElementById("resource-description").value.trim()
      };
    },
    fill: function (item) {
      document.getElementById("resource-title").value = item.title;
      document.getElementById("resource-url").value = item.url;
      document.getElementById("resource-category").value = item.category;
      document.getElementById("resource-description").value = item.description || "";
    },
    reload: function () { loadResources(); }
  });

  async function loadResources() {
    const list = document.getElementById("resources-list");
    const { data, error } = await _supabase
      .from("ceoxb_resources")
      .select("id, title, url, category, description, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      setStatus("resources-status", "Unable to load resources. Please refresh the page.");
      return;
    }

    list.replaceChildren();

    if (data.length === 0) {
      const empty = document.createElement("p");
      empty.className = "admin-empty";
      empty.textContent = "No resources yet.";
      list.appendChild(empty);
      return;
    }

    data.forEach(function (item) {
      const card = document.createElement("article");
      card.className = "dashboard-card admin-application";

      const heading = document.createElement("h2");
      heading.textContent = item.title;

      const meta = document.createElement("p");
      meta.className = "admin-member-email";
      meta.textContent = item.category + " · Added " + formatDate(item.created_at);

      const link = document.createElement("p");
      const href = safeUrl(item.url);
      if (href) {
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        anchor.textContent = item.url;
        link.appendChild(anchor);
      }

      const description = document.createElement("p");
      description.textContent = item.description || "";

      const actions = document.createElement("div");
      actions.className = "admin-application-actions";
      actions.append(
        makeButton("Edit", "admin-decline", function () {
          resourceEditor.edit(item);
        }),
        makeButton("Delete", "admin-danger", function () {
          deleteItem("ceoxb_resources", item.id, "resources-status",
            "Delete the resource \"" + item.title + "\"?", loadResources);
        })
      );

      card.append(heading, meta, link, description, actions);
      list.appendChild(card);
    });
  }

  // ---------------- Start ----------------
  (async function () {
    me = await getCurrentUser();
    showPanel(window.location.hash.slice(1));
  })();
})();
