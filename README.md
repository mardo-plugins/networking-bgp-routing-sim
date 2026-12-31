# Routing · BGP, OSPF & STP Studio

Explain a best path, inspect every equal-cost next hop or find the blocked end of an Ethernet link. Runs offline in Mardo 1.2.8+.

```sh
mardo plugin install mardo.networking-bgp-routing-sim
```

For a local checkout, run `mardo plugin install ./networking-bgp-routing-sim` from the parent folder.

Open **View → Command Palette** (⇧⌘K), search for **Routing**, copy an example and paste it into Markdown. Inside its fence, choose **Show routing diagram**, **Copy protocol report** (Markdown) or **Copy routing SVG** (standalone SVG 1.1). Escape closes the preview.

## BGP · Explain the decision

```bgp
bgp ownAS=64512
prefix 203.0.113.0/24
path West pref=150 aspath=64521,64560 med=40 metric=5 rid=10.0.0.2
path North pref=150 aspath=64521,64560 med=20 metric=20 rid=10.0.0.3
path East pref=150 aspath=64522,64560 med=80 metric=8 rid=10.0.0.4
path Backup pref=90 aspath=64523 metric=2 rid=10.0.0.5
path Loop pref=200 aspath=64524,64512 rid=10.0.0.6
```

**East wins at step 8.** Loop contains the local AS. North beats West on MED, while East belongs to another neighboring AS and survives to win on IGP cost.

![BGP decision funnel and comparison table](screenshots/bgp.png)

Add more `prefix` sections for independent IPv4 network elections. Each path needs a unique name and an IPv4 router ID. Use comma-separated ASNs in `aspath`, or `-` for an empty path. A local path may omit it. Every ASN occurrence counts, including prepends.

Set `reachable=no` to model an unresolved next hop. The default is `reachable=yes`. The simulator excludes unreachable paths and paths containing `ownAS` before comparing weights. An empty prefix or a prefix with only rejected paths has no winner.

| Step | Surviving paths | Default |
| --- | --- | --- |
| 1 | Highest `weight` | 0 |
| 2 | Highest `pref` (LOCAL_PREF) | 100 |
| 3 | `local=yes` over `local=no` | no |
| 4 | Shortest `aspath` | Explicit sequence |
| 5 | Lowest `origin` in order igp, egp, incomplete | igp |
| 6 | Lowest `med` within each neighboring AS | 0 |
| 7 | `via=ebgp` before `via=ibgp` | ebgp |
| 8 | Lowest IGP `metric` | 0 |
| 9 | Lowest numeric `rid`, then lowest peer IPv4 address | Required `rid`, optional `peer` |

The educational model combines RFC 4271 concepts with the listed vendor tie-breakers. MED groups use the leftmost ASN, then `neighbor` for an empty sequence, then the local AS. Step 0 denotes a sole eligible path. For equal router IDs, step 9 compares addresses such as `peer=192.0.2.2` and `peer=192.0.2.10` only if all remaining paths supply them. The report lists unresolved ties and selects the first name in lexical order for display.

## OSPF · Follow an equal-cost route

```ospf
ospf source=Core ref=1000
link Core North bandwidth=100
link Core South cost=10
link North Edge cost=4
link South Edge cost=4 reverse=9
link North South cost=12
link Edge Lab cost=5
router Spare
```

**Lab costs 19 via North or South.** Change `source` to run Dijkstra from another router. A link declares its endpoints. Use `router NAME` for an isolated vertex.

![Shortest paths, equal-cost forwarding and an unreachable router](screenshots/ospf.png)

- Set a positive integer `cost` or give `bandwidth` in Mbps. The reference `ref` defaults to 100 Mbps. This model uses the exact fraction `ref / bandwidth` with no vendor rounding.
- Reverse cost mirrors forward cost unless you set `reverse=9`, `reverseBandwidth=200` or `reverse=off`. This is a single link-state graph. The last option models a directed edge.
- The engine uses integer-scaled rational distances, verifies every Bellman inequality and propagates all equal-cost parents' first hops. Solid green shows the entire shortest-path graph. Dashed red indicates links outside it. The report includes exact costs, directed asymmetries and unreachable routers.
- An unreachable router has infinite cost (∞) and no next hops. The diagram shows it below the reachable routers.

## STP / RSTP · Inspect both ends of each link

```stp
stp mode=rstp
switch Core priority=4096 mac=02:00:00:00:00:01
switch East mac=02:00:00:00:00:02
switch West mac=02:00:00:00:00:03
switch Lab mac=02:00:00:00:00:04
switch Media mac=02:00:00:00:00:05
link Core East cost=4
link Core West cost=4
link East West cost=4
link East Lab cost=19
link West Media cost=19
link Lab Media cost=19
```

**Core wins the root election.** The West end of East–West and the Media end of Lab–Media block. The remaining four links span all five switches.

![Root bridge, forwarding tree, blocked endpoints and port roles](screenshots/stp.png)

- Choose `mode=stp` (default) or `mode=rstp`. The model computes steady-state point-to-point roles for 802.1D and 802.1w. Timers, transitions and shared LAN segments are outside its scope.
- Declare switches before links. Each connected component elects its lowest priority (default 32768), then lowest MAC. Use unique six-octet MACs. Disconnected fabrics produce a forest.
- For `link A B cost=4 reverse=9`, A adds 4 toward B and B adds 9 toward A. Costs default to symmetric. Optional `portA=128.3 portB=128.7` sets priority and port number. Defaults use priority 128 and the one-based link index. Port numbers must be unique per switch.
- Equal root costs break by sender bridge ID, sender port ID and local port ID. Every segment has one designated port. Its peer is a root or blocking/alternate port. The report lists both ends. The engine checks connectivity, cycle freedom and the forwarding count of switches minus components.

## Limits and checks

Use one directive per line, integer fields, and names of up to 24 letters, digits, periods, underscores or hyphens beginning with a letter or digit. Blank lines and `#` comment lines are ignored. Each block supports 65,536 UTF-16 units, up to 128 BGP prefixes and 128 paths total, or 64 nodes and 128 links. For dense maps or abbreviated labels, use the full Markdown tables.

Only `clipboard` is declared. Copy commands write to it. The plugin never reads it, edits notes, binds shortcuts, contacts routers or opens network connections.

Run `node test/verify.mjs` on macOS for Node and Apple JSC parity, XML validation, 672 seeded cases per protocol and the scale benchmark. `npm test` runs the three standalone suites with Node. No install step or dependencies are needed.

[MIT License](LICENSE) · Copyright (c) 2026 Floof Logic LLC
