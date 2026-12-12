# I Built a Self-Hosted Slack Alternative. Here Are Four Engineering Decisions Behind It.

*A phone in the browser, an authentication system I chose not to build, a familiar database, and a RabbitMQ configuration that caused more trouble than I expected.*

At many companies, internal communication is spread across several systems. Chat runs in one cloud service, video meetings in another, and the office phone system sits on a server somewhere in the building. Each has its own administration, data and operational requirements.

That arrangement works for many organizations. For hospitals, banks and government offices, however, keeping communication data outside their own infrastructure can raise security, compliance and audit concerns.

I wanted to build something that could bring chat, video calls and office telephony into one web application, deployed on the organization's own infrastructure. That project is **Konnek**.

Konnek is currently at version 0.1.0. The core features work, but it has not yet been validated through sustained production use. While building it, I made a few decisions that are worth explaining.

[![Konnek's main chat interface](images/konnek-chat-ui-safari.png)]

*Caption: Konnek's main chat interface.*

## 1. Bringing the phone into the browser

Organizations that want to keep control of their data often already have a PBX on their premises. Employees have desk phones and extensions, and the existing phone system is usually deeply embedded in their daily operations.

I did not want Konnek to require them to replace that system. Instead, Konnek integrates with the PBX they already have.

An administrator enters the PBX details and assigns an extension to each user. The browser then registers directly with the PBX using SIP over WebSocket. In the Asterisk setup I tested, the voice media flowed directly between the browser and the PBX rather than through Konnek's application servers.

This makes the phone part of the same workspace. A number in the address book can appear as a contact name. A call with a colleague can be viewed alongside the conversation with that person. When working remotely, users can still use their office extension.

There are two limitations. First, the PBX needs to support WebRTC. Asterisk and FreeSWITCH support it, while older systems may need a gateway. Second, Konnek must be open in the browser for incoming calls to ring.

A mobile app is also on my wish list, but I haven't had the time to work on it yet. Since Konnek is a personal project, I'd be happy to have contributors join me, especially anyone interested in building the mobile app. For now, incoming calls ring only while Konnek is open in the browser, so closing the browser or shutting the laptop takes the extension offline.

[![The dial pad in Konnek](images/konnek-browser-phone-safari.png)]

*Caption: Making an office extension available from the browser.*

## 2. I chose not to build authentication myself

A typical company may use separate accounts for chat, a wiki, Git, ERP and HR. When someone leaves, IT has to disable access in each system. It is easy to miss one.

For Konnek, I decided to delegate authentication to Keycloak. Users sign in through OpenID Connect (OIDC), and Konnek does not handle their login passwords. Features such as multi-factor authentication, password policies and account lockout are managed by Keycloak.

Organizations that already use Active Directory or Microsoft 365 can connect those identity sources to Keycloak, allowing employees to keep using their existing accounts. Organizations without a central identity provider can use Keycloak as a starting point. These integrations need to be configured in Keycloak; Konnek does not set them up automatically.

This gives IT one central place to manage identities. Disabling an account can then be enforced across connected applications, provided each application also handles existing sessions and tokens appropriately.

Why Keycloak? Building a login form is straightforward. Implementing password resets, MFA, brute-force protection, account lockout and a secure administration interface is a much bigger job. Authentication is practically a product of its own, and I did not want to create and maintain another one.

Auth0 and Okta are mature options, but their hosted services would conflict with Konnek's self-hosted goal. Authentik and Zitadel are also worth considering. I chose Keycloak because it has been around for years, is backed by Red Hat and is familiar to many IT teams.

The trade-off is operational overhead. Keycloak is another Java service to deploy and maintain. It needs its own domain and some work to make the login experience fit the application.

## 3. Keeping chat messages in MySQL

Many discussions about chat architecture eventually lead to Cassandra or MongoDB. I kept Konnek's messages in MySQL.

Start with the most common read operation: fetching the latest [30] messages in a room. With an appropriate index on the room and message ID, the database can find the relevant rows without scanning the entire message table. For this access pattern, a well-designed index matters more than choosing a database simply because it is associated with chat systems.

Sending a message also involves more than inserting a row. Konnek checks room membership, [saves the message] and queues a search update [in] the same transaction. Moving messages to a separate database would make consistency across those operations harder to manage.

There is an operational reason too. Konnek is self-hosted, so every additional database is another system the customer's IT team has to back up, monitor and upgrade. Most teams already know MySQL. I would need a good reason before asking them to operate something else.

Consider a company with 1,000 employees, each sending an average of 100 messages per day. That adds up to about 36.5 million messages a year.

Discord moved from Cassandra to ScyllaDB to handle its scale and its trillions of stored messages ([Discord's engineering post](https://discord.com/blog/how-discord-stores-trillions-of-messages)). Slack, which is closer to Konnek's use case, has described running MySQL with Vitess ([Scaling Datastores at Slack with Vitess](https://slack.engineering/scaling-datastores-at-slack-with-vitess/)).

One of the more useful improvements came from reducing the amount of data we store. Initially, read receipts created one row for every user and every message. A message in a 200-person room could therefore create 200 rows just to record who had read it.

Now each user has one read position per room: the ID of the last message they have read. That is enough to determine which messages are still unread, without storing a separate receipt for every message.

[Konnek already supports an optional read replica], retention rules for old messages and Meilisearch for full-text search. Partitioning by date is something I can consider when the data volume makes it worthwhile.

PostgreSQL would also have been a reasonable choice. For this workload, I would rather use a familiar database well than introduce a specialized one without a clear need. Keycloak's data also uses MySQL, so the current stack can run on a single database engine.

## 4. Adding servers without changing application logic

Horizontal scaling is relatively straightforward for a conventional website: add another server, and requests can be handled by any available node.

Chat is different. Each user keeps a long-lived connection to a particular server. Alice might be connected to server 1 while Bob is connected to server 2. When Alice sends Bob a message, the application has to deliver it across those servers. Presence, typing indicators and call state also need to be shared.

Konnek uses three components for this:

- **RabbitMQ** carries messages and events between servers.
- **Redis** stores shared state such as presence, room membership, rate limits and call state.
- **MySQL** remains the source of truth. A message is persisted before delivery, and a reconnecting client can fetch messages it missed.

[If RabbitMQ goes down, live connections drop and unsent messages wait in the browser's offline queue until it reconnects. Anything already saved stays in MySQL.]

Each server runs the same image in one of two roles: an `api` node that handles user connections, or a `worker` that runs background jobs. Redis locks prevent multiple workers from processing the same job at the same time.

Servers can fail without warning, and a crashed server can't clean up after itself. So each node renews a short-lived "I'm alive" key in Redis every 10 seconds. If the node dies, the key expires within 30 seconds, and the sessions it held stop counting toward anyone's online status. Users whose browsers reconnect to another node stay online; the rest go offline once their own presence heartbeat lapses, after about 90 seconds.

[![Konnek's high-level architecture](images/konnek-architecture.png)]

*Caption: High-level architecture of Konnek[, with the phone path going straight from the browser to the PBX].*

### The RabbitMQ issue

Each browser session gets its own queue. I initially configured those queues with `auto-delete`, expecting RabbitMQ to remove them as soon as they had no consumers.

That turned out to be too aggressive.

A reconnect or a React re-render could trigger an unsubscribe. RabbitMQ would immediately delete the queue. The STOMP plugin would then refuse to redeclare a queue that had already been declared on the same connection. The next subscribe failed, and RabbitMQ closed the session.

The fix was to use `x-expires` and let an unused queue expire after 60 seconds instead of deleting it immediately.

I do not have load-test numbers to share yet. The architecture allows additional nodes to be added, but I have not measured how many concurrent users a single server can support. That still needs to be tested.

## Where Konnek stands

Konnek currently includes chat, video calls and browser-based telephony, along with single sign-on and an audit log. Its components can be deployed on an organization's own infrastructure.

The project is at version 0.1.0. It has not yet been through months of use in a real organization, so I am not claiming it is production-ready for every environment. The next step is to find a few organizations willing to run a controlled pilot, as well as people interested in testing or contributing.

Konnek is released under the Apache-2.0 license. IT service providers can deploy it for clients and charge for implementation and support.

The source code, demo video and installation guide are available on GitHub: [github.com/codelabr/konnek](https://github.com/codelabr/konnek).

Which of these four decisions would you have approached differently?
