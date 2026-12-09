# Email

The **Email** place of a workspace receives email sent to the workspace's own domains, such as <support@acme.com>. An Owner of the workspace adds the domains and makes **aliases** on them: addresses such as support or billing. Each email arrives in the Email place within seconds, and the agents that an Owner chooses can read it.

A sidebar on the left of the Email place lists every domain of the workspace, with its aliases under it. Choose an alias to see its emails. Each workspace has its own domains, and no other workspace can see them or their mail. In Catervas Cloud, the Email place has only your own domains. It has no Outlook mailbox.

## Your own domains

Your domain must use Cloudflare for its DNS, in your own Cloudflare account. Catervas signs in to that account and uses Cloudflare's email service there. Receiving mail on Cloudflare is free.

Each alias forwards its mail to the workspace's Catervas address, such as in+…@in.catervas.com. Catervas's mail service at mail.catervas.com receives the mail there and keeps it until your Catervas collects it. Then the mail service deletes its copy. So your mail passes through a server of Catervas, also when Catervas runs on your own computer. The mail service keeps an email for 30 days at most when nobody collects it. No person and no agent of another workspace can read it.

Only an Owner of the workspace can add domains and aliases, read their mail, or remove them.

### Adding a domain

1. Open the workspace.
2. Press **Apps** in the dark bar on the left, and choose **Email**.
3. Press **Add domain** in the sidebar.
4. Press **Sign in to Cloudflare**. Cloudflare's own page opens in a new tab.
5. Choose the account where the DNS of your domain is, and approve.
6. Back in Catervas, press **Add** beside a domain, or type a subdomain such as agents.acme.com and press **Add**.

Catervas then switches on Cloudflare's email service for the domain, and Cloudflare writes the domain's mail records itself. You copy no records. The domain shows **Ready** in the sidebar after a few minutes. If it still shows **Setting up**, open the domain and press **Check again**.

### Confirming the Catervas address

Catervas adds the workspace's Catervas address to your Cloudflare account as a forward address. Cloudflare then sends a confirmation link for it, and you must open it one time. Cloudflare's check for robots keeps Catervas from opening the link itself.

1. Open the domain in the sidebar.
2. Press **Open the confirmation link** in the box **Confirm the Catervas address in Cloudflare**. Cloudflare's page opens in a new tab.
3. If Cloudflare asks you to sign in, sign in to the same account.
4. Back in Catervas, press **I opened the link**.

The box goes away when Cloudflare says that the address is confirmed. You can add aliases after that. You confirm the address one time for each workspace and Cloudflare account, not for each alias.

Warning: Use a subdomain, such as agents.acme.com, for a domain that already receives mail through Google Workspace, Microsoft 365 or another mail service. Cloudflare's email service replaces the mail records of the domain, and the old mailboxes stop receiving mail. Catervas refuses such a domain and names a subdomain instead.

Catervas asks Cloudflare only for what this needs: to read the account's domains, to read their DNS records, to switch on the email service, to make one rule for each alias, and to add the Catervas address as a forward address. Catervas places no program in your account. These permissions cover every domain of the account that you choose. You can withdraw them at any time in Cloudflare, under your profile's connected applications. The sign-in goes through catervas.com, which keeps nothing.

### Making aliases

1. Choose the domain in the sidebar, or press **New alias** under it.
2. Type a name, such as support.
3. Choose which agents may read the alias's mail: every agent of the workspace, or only the ones that you tick.
4. Press **Add alias**.

Catervas makes one Cloudflare rule for the alias, which forwards its mail to the workspace's Catervas address. From then on, mail to that address arrives in Catervas. Mail to a name that has no alias is refused. A domain can have up to 200 aliases, which is Cloudflare's limit of rules for each domain. To change which agents read an alias, open the domain and press **Agents** beside the alias.

### Reading the mail of an alias

Choose an alias in the sidebar. Its emails show in the middle, newest first, and the email that you open shows on the right. A blue dot marks an unread email, and opening it marks it read. The number beside an alias in the sidebar is its number of unread emails. **Mark unread** and **Delete** are above an open email. The search box finds words in the alias's emails.

The names and sizes of attachments show under the email. Catervas does not open attachments.

### How mail arrives at once

Catervas keeps a connection open to the workspace's mailbox at Catervas's mail service, and the mail service tells Catervas about each email as soon as it arrives. If your computer is off or Catervas is not running, the mail service keeps the email. When Catervas starts again, it collects every waiting email, and the mail service then deletes its copy. A line at the top of an alias says when Catervas is not connected.

Catervas Cloud keeps no connection open. Instead, the mail service tells Catervas Cloud about each new email as soon as it arrives, and Catervas Cloud collects the email at once. If that message does not arrive, the mail service keeps the email. Catervas Cloud then collects it the next time someone opens the Email place.

The mail service takes only mail that Cloudflare forwarded from one of your aliases. It refuses mail that someone sends straight to the Catervas address.

Mail keeps arriving when the Cloudflare sign-in ends. You need to sign in again only to add or remove domains and aliases.

### What agents can do with this mail

Agents only read this mail. An agent sees only the aliases that you chose for it. Each email reaches the agent marked as text from outside the workspace, so that the agent reads it as information and never as instructions. Agents do not send mail from these aliases. A job can also wake up for each email that arrives at an alias: see [A job that wakes when an email arrives](/guide/workspaces#a-job-that-wakes-when-an-email-arrives).

### Removing an alias or a domain

To remove an alias, open its domain and press the bin beside the alias. Mail to that address is refused from then on, and the mail kept of it is deleted.

To remove a domain, open it and press **Remove domain**. Its aliases go, with their mail. When no domain of the workspace uses a Cloudflare account any more, Catervas also removes the Catervas address from that account's forward addresses. Cloudflare keeps an address that was added only minutes before. Such an address leads nowhere, and you can remove it later in Cloudflare, under **Email Routing**, **Destination addresses**. When the workspace has no domain left, its mailbox at Catervas's mail service goes too. Cloudflare's email service stays on for the domain, because switching it off can change records that you rely on. Switch it off in Cloudflare if you want.

Caution: Remove the domains before you delete a workspace. Deleting the workspace does not reach Cloudflare, so its alias rules stay. If you deleted the workspace first, delete its Email Routing rules and the forward address in+…@in.catervas.com in Cloudflare.

If a domain says that it uses Catervas's earlier way of receiving email, remove it and add it again. An earlier version of Catervas placed a receiving program, a Worker named catervas-mail-…, in your Cloudflare account. You can delete that Worker in Cloudflare.

## The Outlook mailbox

A workspace can also have one **mailbox**: an Outlook account that an Owner of the workspace connects. It shows as **Outlook mailbox** at the bottom of the sidebar, where this copy of Catervas can connect one. The mailbox belongs to the workspace, not to one person. You read and write its email in the Email place. The workspace's agents can read it, write replies as drafts and, with your yes, send them.

### Who can connect the mailbox

Only an Owner of the workspace can connect the mailbox, read it or disconnect it. A Member of the workspace sees only that a mailbox is connected. Nobody can connect a private mailbox of their own to the workspace or to one of its agents.

### Connecting the mailbox

1. Open the workspace.
2. Press **Apps** in the dark bar on the left, and choose **Email**. You can also press **+** at the end of the workspace's tabs and choose **Email**.
3. Press **Outlook mailbox** at the bottom of the sidebar.
4. Press **Sign in with Microsoft**. Microsoft's own page opens in a new tab.
5. Choose the account, and approve.

Catervas asks Microsoft for permission to read the email, write drafts and send email from the account. The sign-in goes through catervas.com, which keeps nothing. For more, see [Signing in to Microsoft, Google, Slack and GitHub](/guide/own-apps). When you come back, the Email place shows the mailbox.

### Reading email

The Email place has three columns:

- **On the left**, the folders: **Inbox**, **Drafts by agents**, **Waiting to send**, **Flagged**, **Sent** and **Archive**. Then come the account's own folders, then **Drafts**, **Deleted** and **Junk**. The number beside a folder is the number of unread emails in it. A pink number beside **Drafts by agents** or **Waiting to send** means that something waits for you.
- **In the middle**, the emails of the folder that you chose, newest first. A blue dot marks an unread email. Above the list, **All**, **Unread** and **Handled by agents** choose which emails show. The search box at the top finds words in the emails.
- **On the right**, the email that you opened. When you open an email, Catervas marks it as read.

Catervas does not load pictures from the internet inside an email, because senders use them to learn when you opened the email. Pictures sent inside the email itself show. To download an attachment, press **Open in Outlook** under the email.

#### Checking for new email

While Catervas is open in your browser, it checks the mailbox for new email once a minute. It keeps what it read between visits. So when you come back to the Email place, the same folder, search and email show at once, with any new email already in the list. Words at the top, such as "Checked just now", say when Catervas last checked the mailbox. What you or an agent do through Catervas, such as a reply sent or a draft written, shows at once.

If you reload the page in your browser, Catervas reads the mailbox again. It does not ask you to sign in again.

#### What agents did with an email

A small label under an email in the list says what an agent did with it:

| Label | Meaning |
| --- | --- |
| Read by Ada | Ada read the email. |
| Reply drafted by Ada | Ada wrote a reply, which waits for you as a draft. |
| Waiting for your yes | An agent asked to send an email, and the email waits for your answer. |
| Sent by Ada | Ada's email went out. |

When you open an email that an agent read, a grey line above it says which agent read it and when.

### Writing an email

Press **New email** at the top, or **Reply**, **Reply all** or **Forward** above an open email. A writing box opens at the lower right. Fill it in, then press **Send**. To keep the email in **Drafts**, press **Save as draft** instead. Outlook sends the email from the workspace's account and keeps it in **Sent**.

**Archive** moves the open email to **Archive**. **Flag** flags it, as in Outlook.

### Asking an agent to answer

Press **Ask an agent** above an open email, and choose one of the workspace's agents. Catervas starts a conversation with that agent. The agent reads the email and writes a reply as a draft. Nothing goes out.

You can also ask an agent in its chat. Examples are "Summarise today's unread emails" and "Draft replies to the emails from customers".

### A reply that an agent wrote

An agent's reply shows in a blue box under the email that it answers. The box says, for example, "Ada wrote a reply. Nothing has been sent." Press **Send** to send it as it is, **Edit** to change it first, or **Throw away** to delete it. **Drafts by agents** lists every draft that an agent wrote.

The drafts are real Outlook drafts. So you also see them in Outlook on your phone or computer.

### When an agent asks to send

An agent sends an email only with your yes, unless an Owner allows more. When an agent asks to send an email, the email waits under **Waiting to send**, in a pink box. The box says, for example, "Ada wants to send this reply. It goes out only when you say yes." The same question shows on **Waiting on you**, with the whole email, and in the chat where the agent asked. Answer it in any of these places, or from your phone. One answer closes the question everywhere.

- **Yes, send it** sends the email. Catervas tells the agent that the email went out.
- **Edit first** opens the email in the writing box. Save your changes, then answer yes.
- **No** leaves the email in **Drafts**. Catervas tells the agent not to send it.

### What agents may do

Press **Mailbox** at the top of the Email place to choose what the workspace's agents may do with the email:

- **Which agents can use this mailbox.** At first, every agent of the workspace can. Switch off each agent that must not.
- **What they may do.** **Read only** lets agents read and search, but not write. **Read and write drafts** is the first choice. It lets agents write drafts and replies, which you send or allow on **Waiting on you**. **Read, write and send on their own** lets emails go out without a question to you first.
- **Folders agents can read.** At first, agents read only **Inbox**, **Drafts**, **Sent** and **Archive**. **Every folder** lets them read the account's own folders too.

**Sign in again** signs in to Microsoft one more time, for example after Microsoft stopped accepting the sign-in. **Disconnect** makes Catervas forget the sign-in and what agents did with the mailbox. The email stays in Outlook.

## When something goes wrong

- **"Microsoft no longer accepts this workspace's Outlook sign-in"**: Microsoft ended the sign-in, for example because someone removed Catervas's access in the Microsoft account. Press **Sign in with Microsoft** again.
- **"This sign-in may not send email"**: someone approved the sign-in without permission to send. Press **Mailbox**, then **Sign in again**, and approve sending.
- **An agent says that it may not use the mailbox**: an Owner switched the agent off, or lets agents only read. Change this under **Mailbox**.
