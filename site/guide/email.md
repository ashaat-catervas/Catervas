# Email

Each workspace can have one **mailbox**: an Outlook account that an Owner of the workspace connects. The mailbox belongs to the workspace, not to one person. You read and write its email in the workspace's **Email** place. The workspace's agents can read it, write replies as drafts and, with your yes, send them.

For now, you can connect only Outlook, with a work, school or personal Microsoft account. Each workspace connects its own mailbox, and no other workspace can see it. Email is in the Catervas that you install on your computer. Catervas Cloud does not have it yet.

## Who can connect the mailbox

Only an Owner of the workspace can connect the mailbox, read it or disconnect it. A Member of the workspace sees only that a mailbox is connected. Nobody can connect a private mailbox of their own to the workspace or to one of its agents.

## Connecting the mailbox

1. Open the workspace.
2. Press **Apps** in the dark bar on the left, and choose **Email**. You can also press **+** at the end of the workspace's tabs and choose **Email**.
3. Press **Sign in with Microsoft**. Microsoft's own page opens in a new tab.
4. Choose the account, and approve.

Catervas asks Microsoft for permission to read the email, write drafts and send email from the account. The sign-in goes through catervas.com, which keeps nothing. For more, see [Signing in to Microsoft, Google, Slack and GitHub](/guide/own-apps). When you come back, the Email place shows the mailbox.

## Reading email

The Email place has three columns:

- **On the left**, the folders: **Inbox**, **Drafts by agents**, **Waiting to send**, **Flagged**, **Sent** and **Archive**. Then come the account's own folders, then **Drafts**, **Deleted** and **Junk**. The number beside a folder is the number of unread emails in it. A pink number beside **Drafts by agents** or **Waiting to send** means that something waits for you.
- **In the middle**, the emails of the folder that you chose, newest first. A blue dot marks an unread email. Above the list, **All**, **Unread** and **Handled by agents** choose which emails show. The search box at the top finds words in the emails.
- **On the right**, the email that you opened. When you open an email, Catervas marks it as read.

Catervas does not load pictures from the internet inside an email, because senders use them to learn when you opened the email. Pictures sent inside the email itself show. To download an attachment, press **Open in Outlook** under the email.

### Checking for new email

While Catervas is open in your browser, it checks the mailbox for new email once a minute. It keeps what it read between visits. So when you come back to the Email place, the same folder, search and email show at once, with any new email already in the list. Words at the top, such as "Checked just now", say when Catervas last checked the mailbox. What you or an agent do through Catervas, such as a reply sent or a draft written, shows at once.

If you reload the page in your browser, Catervas reads the mailbox again. It does not ask you to sign in again.

### What agents did with an email

A small label under an email in the list says what an agent did with it:

| Label | Meaning |
| --- | --- |
| Read by Ada | Ada read the email. |
| Reply drafted by Ada | Ada wrote a reply, which waits for you as a draft. |
| Waiting for your yes | An agent asked to send an email, and the email waits for your answer. |
| Sent by Ada | Ada's email went out. |

When you open an email that an agent read, a grey line above it says which agent read it and when.

## Writing an email

Press **New email** at the top, or **Reply**, **Reply all** or **Forward** above an open email. A writing box opens at the lower right. Fill it in, then press **Send**. To keep the email in **Drafts**, press **Save as draft** instead. Outlook sends the email from the workspace's account and keeps it in **Sent**.

**Archive** moves the open email to **Archive**. **Flag** flags it, as in Outlook.

## Asking an agent to answer

Press **Ask an agent** above an open email, and choose one of the workspace's agents. Catervas starts a conversation with that agent. The agent reads the email and writes a reply as a draft. Nothing goes out.

You can also ask an agent in its chat. Examples are "Summarise today's unread emails" and "Draft replies to the emails from customers".

## A reply that an agent wrote

An agent's reply shows in a blue box under the email that it answers. The box says, for example, "Ada wrote a reply. Nothing has been sent." Press **Send** to send it as it is, **Edit** to change it first, or **Throw away** to delete it. **Drafts by agents** lists every draft that an agent wrote.

The drafts are real Outlook drafts. So you also see them in Outlook on your phone or computer.

## When an agent asks to send

An agent sends an email only with your yes, unless an Owner allows more. When an agent asks to send an email, the email waits under **Waiting to send**, in a pink box. The box says, for example, "Ada wants to send this reply. It goes out only when you say yes." The same question shows on **Waiting on you**, with the whole email, and in the chat where the agent asked. Answer it in any of these places, or from your phone. One answer closes the question everywhere.

- **Yes, send it** sends the email. Catervas tells the agent that the email went out.
- **Edit first** opens the email in the writing box. Save your changes, then answer yes.
- **No** leaves the email in **Drafts**. Catervas tells the agent not to send it.

## What agents may do

Press **Mailbox** at the top of the Email place to choose what the workspace's agents may do with the email:

- **Which agents can use this mailbox.** At first, every agent of the workspace can. Switch off each agent that must not.
- **What they may do.** **Read only** lets agents read and search, but not write. **Read and write drafts** is the first choice. It lets agents write drafts and replies, which you send or allow on **Waiting on you**. **Read, write and send on their own** lets emails go out without a question to you first.
- **Folders agents can read.** At first, agents read only **Inbox**, **Drafts**, **Sent** and **Archive**. **Every folder** lets them read the account's own folders too.

**Sign in again** signs in to Microsoft one more time, for example after Microsoft stopped accepting the sign-in. **Disconnect** makes Catervas forget the sign-in and what agents did with the mailbox. The email stays in Outlook.

## When something goes wrong

- **"Microsoft no longer accepts this workspace's Outlook sign-in"**: Microsoft ended the sign-in, for example because someone removed Catervas's access in the Microsoft account. Press **Sign in with Microsoft** again.
- **"This sign-in may not send email"**: someone approved the sign-in without permission to send. Press **Mailbox**, then **Sign in again**, and approve sending.
- **An agent says that it may not use the mailbox**: an Owner switched the agent off, or lets agents only read. Change this under **Mailbox**.
