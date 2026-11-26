/**
 * Built-in sample study material.
 *
 * SHORT_SAMPLE is deliberately under the 1,500-character on-device threshold,
 * so in Auto mode it routes to Gemini Nano. LONG_SAMPLE is well over it, so
 * Auto mode sends it to cloud Gemini — the pair demonstrates the hybrid
 * router in under a minute.
 */

export const SHORT_SAMPLE = `Photosynthesis is the process by which green plants, algae, and some bacteria convert light energy into chemical energy stored in glucose. It takes place mainly in the leaves, inside organelles called chloroplasts, which contain the green pigment chlorophyll.

The overall equation is: 6CO2 + 6H2O + light energy → C6H12O6 + 6O2. In words, carbon dioxide from the air and water from the soil are converted into glucose and oxygen, using energy from sunlight.

Photosynthesis happens in two stages. The light-dependent reactions occur in the thylakoid membranes of the chloroplast. They split water molecules, releasing oxygen, and produce the energy carriers ATP and NADPH. The light-independent reactions, known as the Calvin cycle, take place in the stroma. They use ATP and NADPH to fix carbon dioxide into glucose.

The rate of photosynthesis is affected by light intensity, carbon dioxide concentration, and temperature. Whichever factor is in shortest supply is called the limiting factor. Photosynthesis matters because nearly all life on Earth depends on it: it produces the oxygen we breathe and forms the base of almost every food chain.`;

export const LONG_SAMPLE = `How the Internet Works

The Internet is a global network of networks: millions of private, public, academic, and government networks linked together so that any connected computer can exchange data with any other. It is not owned by any single company or government. Instead, it runs on shared, open standards — protocols — that every network agrees to follow.

At the heart of the Internet is the idea of packet switching. When you send data, such as an email or a photo, your device does not open a dedicated line to the destination. Instead, the data is broken into small chunks called packets. Each packet carries a header with the sender's address, the destination's address, and a sequence number. Packets travel independently across the network, possibly by completely different routes, and are reassembled in the correct order when they arrive. If a packet is lost or corrupted, only that packet needs to be resent, which makes the system efficient and robust: there is no single path whose failure breaks the whole conversation.

Every device on the Internet needs an address, and this is the job of the Internet Protocol, IP. An IP address identifies a device's connection point on the network. The older IPv4 format uses four numbers separated by dots, such as 192.168.0.1, and provides about 4.3 billion addresses. Because the world ran out of IPv4 addresses, a newer format, IPv6, was introduced, using longer hexadecimal addresses that provide an effectively unlimited supply. Most home devices are assigned addresses automatically by a protocol called DHCP when they join a network.

Carrying the packets reliably is the job of TCP, the Transmission Control Protocol. TCP opens a connection between two devices, numbers every packet, waits for acknowledgements that packets arrived, and resends anything that goes missing. Together, TCP and IP — written TCP/IP — form the core protocol suite of the Internet. Not every application needs TCP's guarantees, though. Live video calls and online games often use UDP, a lighter protocol that sends packets without checking they arrived, trading a little reliability for lower delay.

Numbers are hard for humans to remember, so the Internet has the Domain Name System, DNS — often described as the phone book of the Internet. When you type a name such as www.example.com into a browser, your device asks a DNS resolver for the IP address behind that name. The resolver may already have the answer cached; if not, it queries a chain of servers — root servers, then the servers for the top-level domain such as .com, then the domain's own authoritative server — and returns the address, usually within milliseconds.

On top of this foundation sit the protocols people actually experience. The Web runs on HTTP and its encrypted successor HTTPS, which browsers use to request pages, images, and data from web servers. Email travels using SMTP for sending and IMAP or POP3 for receiving. File transfers, video streaming, messaging apps, and cloud storage all build on the same packet-switched base, each adding its own rules on top.

Physically, the Internet is cables and radio waves. Continents are joined by undersea fibre-optic cables carrying pulses of light. Within cities, data travels through fibre, copper telephone lines, and cable TV networks to homes and offices, and the final metres are often wireless: Wi-Fi inside buildings and 4G or 5G mobile networks outside them. Along the way, devices called routers read each packet's destination address and forward it to the next router on the best available path, a decision made again at every hop. Large networks exchange traffic at Internet Exchange Points and through private peering agreements, while Internet Service Providers, ISPs, sell access to homes and businesses and connect them to this global mesh.

When you load a web page, all of these pieces fire in sequence: your browser asks DNS for the server's address, opens a TCP connection (protected by TLS encryption if the site uses HTTPS), sends an HTTP request, receives the page as a stream of packets, reassembles them, and renders the result — often in less than a second, across a path that may cross an ocean and back.`;
