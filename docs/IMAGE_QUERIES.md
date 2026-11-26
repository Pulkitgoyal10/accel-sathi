# Image search queries (V2a)

Curated search words per product. `scripts/build-images.ts` tries them in order and takes one usable photo per query,
then goes back for more if a product still has fewer than three. Hits are skipped when the tags show people, faces,
logos, brand names, text or animals, when the photo is under 1000 px wide, or when another product already uses it.
Tags miss a lot, so every pick was also checked by eye. The checked picks live in `scripts/content/image-pins.json`
(query + Pixabay image ID); a pinned product uses exactly those photos. Remove a product's pins to go back to its queries.
Rejected on visual review (V2a), although their tags passed: visible maker marks on routers, drives, servers, a laptop and a
card terminal; app logos and app screens; a cat; cafe signs and a priced menu board; and off-topic scenes.
To swap a photo: add `assets/raw/<id>/*.jpg` plus `source.txt` (`author=`, `license=`, `url=`) and run with `IMAGE_SOURCE=manual`,
or edit the product's pins and re-run `npm.cmd run images:build -- --only <id>`.

| Product | Name | Queries (in order) |
|---|---|---|
| P01 | Biz Fibre 100 | `wifi router`, `fibre optic cable`, `laptop work desk`, `office wifi` |
| P02 | Biz Fibre 300 | `fibre optic cable`, `laptop work desk`, `wifi router`, `office wifi` |
| P03 | Biz Fibre 1G | `fibre optic cable`, `fiber optic`, `lan cable router`, `wifi router`, `office wifi` |
| P04 | Biz 5G AirFiber 100 | `cell tower`, `telecommunication mast`, `wifi router`, `fibre optic cable`, `office wifi` |
| P05 | Internet Leased Line 20 | `fibre optic cable`, `fiber optic`, `lan cable router`, `wifi router`, `office wifi` |
| P06 | Internet Leased Line 100 | `fibre optic cable`, `network switch`, `server cabinet`, `wifi router`, `office wifi` |
| P07 | Business Postpaid 299 | `sim card`, `smartphone messaging`, `cell tower`, `smartphone mobile network`, `mobile phone signal tower` |
| P08 | Business Postpaid 599 | `sim card`, `smartphone hand`, `telecommunication mast`, `smartphone mobile network`, `mobile phone signal tower` |
| P09 | Backup 4G/5G Failover | `4g router sim`, `nano sim`, `telecommunication mast`, `backup internet router`, `wireless modem` |
| P10 | Managed SD-WAN | `network cables switch`, `lan cable router`, `data center`, `network server rack`, `data center network` |
| P11 | Static IP | `ethernet cable port`, `network switch`, `server cabinet`, `server rack network`, `cloud server` |
| P12 | Cloud Telephony / SIP | `desk phone`, `headset`, `telephone desk`, `office telephone`, `call center headset` |
| P13 | Toll-free Number | `headset`, `call center`, `call center headset`, `customer service phone`, `telephone helpline` |
| P14 | Business SMS 10k | `mobile message notification`, `typing smartphone`, `sms text message phone`, `mobile notification`, `smartphone messaging` |
| P15 | WhatsApp Business API Starter | `chat bubbles`, `smartphone chat messaging`, `online shopping phone`, `customer support chat` |
| P16 | Cloud Email & Office Suite | `email laptop`, `cloud computing`, `email laptop office`, `team video meeting laptop` |
| P17 | Cloud Backup 1 TB | `cloud storage backup`, `data center`, `cloud computing server`, `external hard drive data`, `data backup server` |
| P18 | Website + Domain Starter | `web design`, `web development code`, `website design laptop`, `online store website` |
| P19 | Cloud POS & Billing | `card payment terminal`, `barcode scanner`, `point of sale terminal`, `cash register retail`, `tablet billing store` |
| P20 | Endpoint Security | `antivirus protection computer`, `padlock laptop`, `cyber security shield`, `laptop security lock` |
| P21 | Managed Firewall | `circuit board lock`, `cyber security lock`, `firewall network security`, `server room security` |
| P22 | Secure Wi-Fi with Guest Network | `wifi router`, `cafe wifi`, `laptop work desk`, `wifi access point`, `wireless router office`, `wifi router ceiling` |
| P23 | Cloud CCTV | `cctv security camera`, `surveillance camera building`, `ip camera wall` |
| P24 | Machine Monitoring IoT | `industrial machine factory`, `cnc machine`, `pressure gauge industry`, `iot sensor`, `smart factory sensor` |
| P25 | Fleet Tracker | `warehouse trucks`, `logistics truck fleet`, `delivery van`, `gps tracking map` |

## Picks (logged by the last run)

| Product | Query used | Rank in results | Note |
|---|---|---|---|
| P01 | `wifi router` | 2 | pinned after visual review |
| P01 | `fibre optic cable` | 1 | pinned after visual review |
| P01 | `laptop work desk` | 20 | pinned after visual review |
| P02 | `fibre optic cable` | 4 | pinned after visual review |
| P02 | `fibre optic cable` | 2 | pinned after visual review |
| P02 | `laptop work desk` | 27 | pinned after visual review |
| P03 | `fibre optic cable` | 3 | pinned after visual review |
| P03 | `fiber optic` | 6 | pinned after visual review |
| P03 | `lan cable router` | 2 | pinned after visual review |
| P04 | `cell tower` | 7 | pinned after visual review |
| P04 | `cell tower` | 3 | pinned after visual review |
| P04 | `telecommunication mast` | 1 | pinned after visual review |
| P05 | `fibre optic cable` | 5 | pinned after visual review |
| P05 | `fiber optic` | 8 | pinned after visual review |
| P05 | `lan cable router` | 4 | pinned after visual review |
| P06 | `fibre optic cable` | 6 | pinned after visual review |
| P06 | `network switch` | 2 | pinned after visual review |
| P06 | `server cabinet` | 2 | pinned after visual review |
| P07 | `sim card` | 2 | pinned after visual review |
| P07 | `smartphone messaging` | 1 | pinned after visual review |
| P07 | `cell tower` | 6 | pinned after visual review |
| P08 | `sim card` | 4 | pinned after visual review |
| P08 | `smartphone hand` | 14 | pinned after visual review |
| P08 | `telecommunication mast` | 8 | pinned after visual review |
| P09 | `4g router sim` | 1 | pinned after visual review |
| P09 | `nano sim` | 1 | pinned after visual review |
| P09 | `telecommunication mast` | 3 | pinned after visual review |
| P10 | `network cables switch` | 2 | pinned after visual review |
| P10 | `lan cable router` | 8 | pinned after visual review |
| P10 | `data center` | 6 | pinned after visual review |
| P11 | `ethernet cable port` | 1 | pinned after visual review |
| P11 | `network switch` | 5 | pinned after visual review |
| P11 | `server cabinet` | 1 | pinned after visual review |
| P12 | `desk phone` | 1 | pinned after visual review |
| P12 | `headset` | 6 | pinned after visual review |
| P12 | `telephone desk` | 15 | pinned after visual review |
| P13 | `headset` | 11 | pinned after visual review |
| P13 | `call center` | 6 | pinned after visual review |
| P13 | `call center headset` | 4 | pinned after visual review |
| P14 | `mobile message notification` | 5 | pinned after visual review |
| P14 | `mobile message notification` | 3 | pinned after visual review |
| P14 | `typing smartphone` | 12 | pinned after visual review |
| P15 | `chat bubbles` | 4 | pinned after visual review |
| P15 | `chat bubbles` | 6 | pinned after visual review |
| P15 | `chat bubbles` | 11 | pinned after visual review |
| P16 | `email laptop` | 1 | pinned after visual review |
| P16 | `email laptop` | 4 | pinned after visual review |
| P16 | `cloud computing` | 1 | pinned after visual review |
| P17 | `cloud storage backup` | 1 | pinned after visual review |
| P17 | `data center` | 1 | pinned after visual review |
| P17 | `cloud computing server` | 2 | pinned after visual review |
| P18 | `web design` | 3 | pinned after visual review |
| P18 | `web development code` | 1 | pinned after visual review |
| P18 | `web development code` | 4 | pinned after visual review |
| P19 | `card payment terminal` | 8 | pinned after visual review |
| P19 | `barcode scanner` | 2 | pinned after visual review |
| P19 | `barcode scanner` | 4 | pinned after visual review |
| P20 | `antivirus protection computer` | 1 | pinned after visual review |
| P20 | `padlock laptop` | 8 | pinned after visual review |
| P20 | `padlock laptop` | 2 | pinned after visual review |
| P21 | `circuit board lock` | 1 | pinned after visual review |
| P21 | `cyber security lock` | 1 | pinned after visual review |
| P21 | `circuit board lock` | 3 | pinned after visual review |
| P22 | `wifi router` | 9 | pinned after visual review |
| P22 | `cafe wifi` | 14 | pinned after visual review |
| P22 | `laptop work desk` | 7 | pinned after visual review |
| P23 | `cctv security camera` | 1 | pinned after visual review |
| P23 | `surveillance camera building` | 1 | pinned after visual review |
| P23 | `ip camera wall` | 1 | pinned after visual review |
| P24 | `industrial machine factory` | 1 | pinned after visual review |
| P24 | `cnc machine` | 6 | pinned after visual review |
| P24 | `pressure gauge industry` | 1 | pinned after visual review |
| P25 | `warehouse trucks` | 1 | pinned after visual review |
| P25 | `logistics truck fleet` | 1 | pinned after visual review |
| P25 | `warehouse trucks` | 5 | pinned after visual review |
