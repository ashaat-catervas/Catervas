# The board

Every workspace has a **board** of its own: columns such as To do, Doing and Done, each holding cards. A card is a piece of work. You can give a card to one of the workspace's agents or keep it for yourself, and agents can add cards and move them as they work, so the board shows at a glance what is waiting, what is being done and what is finished.

The board belongs to Catervas itself. It works with nothing else connected.

## Opening the board

Press **Board** under a workspace in the sidebar, or open the workspace and choose the **Board** tab.

## Columns

A new board has three columns: **To do**, **Doing** and **Done**.

- **To add a column**, press **Add column**, type its name and press Enter.
- **To rename, move or delete a column**, open its **⋯** menu. Deleting a column moves its cards to the column on its left, so no card is lost. A board always keeps at least one column.

The number beside a column's name is how many cards it holds. Sub-cards are not counted, because they sit inside their card rather than in a column.

### Pages of a column

A column shows its **20 newest cards**, in the column's own order. When it holds more, the foot of the column says which ones you are seeing, such as "1–20 of 143", and the arrows beside it step to older and newer cards. Each column has its own pages, so going to older cards in Done leaves To do where it was. The **List** tab has the same arrows under each column.

Catervas reads each page when you ask for it. The rest of the board stays on your computer's disk until you go to its page, so even a board of thousands of cards opens quickly.

## Cards

- **To add a card**, press **Add card** at the foot of a column, or the **+** at its top to add it at the top. Type what needs doing and press Enter; the box stays open for the next card. Press Escape when you are done.
- **To move a card**, drag it to another column, or up and down within its own. On a phone, or if you prefer not to drag, open the card's **⋯** menu and choose where it goes. From the keyboard, hold Alt and press an arrow key on a card.
- **To find a card**, type in **Find a card** above the board. Cards are found by their title, description, labels and who they are given to, on every page, and each column then shows the cards it found, 20 at a time.

A card shows its labels, its title, who it is given to, its due day, a flag for its priority, how many of its sub-cards are done (such as "2/6"), and how many comments and files it has. A due day that has passed is shown in red.

## An opened card

Press a card to open it in a large window over the board. The card itself is on the left, and its comments and history are on the right.

Along the top, a path shows where the card sits, such as "Northwind / Board / Doing". The arrows step to the card above or below in the same column, and the bin deletes the card.

On the left you can change:

- its **title**, by clicking it;
- its **column**. The arrow beside it moves the card to the next column, and the tick moves it to Done;
- its **dates**: a start day and a due day;
- who it is **given to**: nobody, you, or one of the workspace's agents;
- its **priority**: Urgent, High, Normal or Low;
- its **labels**, short words such as "Bug" or "Website";
- its **description**, in the same editor as pages, so lists, tables and formulas work. A long description folds away behind **Show more**;
- its **files**. Press **Attach file** to add a PDF, a document, a spreadsheet or a picture, up to 20 MB each.

On the right is the card's **activity**: its comments and what changed on it, such as "moved it from To do to Doing", in one timeline with a heading for each day. Write a comment in the box at the bottom and press **Comment**, or Ctrl and Enter. The button at the top of the window hides the activity, so that the card can use the whole width.

When a card is given to an agent, the card shows the agent's Cato, whose colour says which agent program it runs on, and a mark that says whether the agent is working, waiting for you or stopped. **Open conversation** on the opened card takes you to that agent.

To delete a card, use the bin at the top of the opened card, or **Delete card** in its **⋯** menu. Its comments go with it, and so do its sub-cards. Catervas says first how many sub-cards will go.

## Sub-cards

A card can hold smaller cards inside it, called **sub-cards**, for the steps of a larger piece of work. Each sub-card has its own column, person, dates, priority, comments and files, just like a card.

- **To add a sub-card**, open the card, type a title in **Add a sub-card** and press Enter.
- **To finish a sub-card**, press the circle at the start of its row. It moves to Done, and the bar above the list shows how many are done. Finished sub-cards fold away behind **Show … done**.
- **To open a sub-card**, press its title. It opens in the same window, and the path at the top names the card it sits inside.
- **To put an existing card inside another**, open it and choose the card under **Put inside**, which lists the cards on the pages the board is showing. To take a sub-card out again, open it and press **Make it a card of the board**. Its comments and history stay with it.

Sub-cards go one level deep: a sub-card cannot hold sub-cards of its own, and a card that holds sub-cards cannot be put inside another card. Catervas keeps every sub-card together with its card, so the two always stay in the same workspace.

A board holds up to 10,000 cards, sub-cards included.

## Moving cards to another workspace

You can move a card, with all its sub-cards, or a whole board to another workspace. You need to be an Owner of both workspaces.

- **To move one card**, open it and press the folder button at the top of the window, then choose the workspace and press **Move**.
- **To move the whole board**, press **Move board** above the board. Every column and every card goes.

Everything kept about a card goes with it: its sub-cards, comments, labels, dates, priority, history and files. Its id stays the same, so a link to it still finds it.

Columns are matched by name, and a column the other workspace lacks is added at the end of its board. A card given to an agent is given to nobody in the other workspace, because the agent stays in its own workspace. A card given to someone who is not in the other workspace is given to nobody too. In both cases a comment on the card says who had it. A sub-card moved on its own becomes an ordinary card there.

Agents cannot move cards between workspaces.

## The List

The **List** tab, which you add with the **+** at the end of the tabs on the workspace's Home, shows the same cards as rows instead of columns. Each column of the board is a group in the list, with its cards beneath it and how many it holds. Each row says who the card is given to, what that agent is doing now, the card's labels and its due day; a due day that has passed is in red.

Press a heading, such as **Due** or **Given to**, to order the cards in every group by it; press it again to go back to the board's order. Press a row to open the card, as on the board. Nothing is copied: a card moved on the board moves in the list too, and the search box and the "whose cards" choice work the same way.

## What agents can do on the board

The workspace's agent can read the board, add cards and sub-cards, change them, move them to another column and write comments. Ask in your own words, for example "keep track of the bugs we found today on the board" or "move your card to Done when you have finished".

Only you give cards to agents. The agent can take a card for itself, or give a card to you or to nobody, but it never gives a card to another agent. When it thinks a card belongs with someone else, it says so in its reply, and you decide.

When you give a card to an agent, Catervas tells that agent in a message, with what the card says; an agent that is stopped is started first. The message opens a conversation of its own in the agent, called **Card ·** followed by the card's title, and whatever comes later about the card, such as a comment you write on it, goes to the same conversation. The agent's instructions ask it to keep the cards given to it up to date: to move a card to Doing when it starts, to Done when it finishes, and to write what it did as a comment.

## Board settings

Press **Board settings** above the board to choose one thing:

- **Tell an agent when it is given a card.** On to begin with. Switch it off if you would rather tell the agent yourself.

Only you can delete cards and columns.
