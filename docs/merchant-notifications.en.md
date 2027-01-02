# Notification channels for Taiwanese shopping platforms

[繁體中文](merchant-notifications.md) · English

Reviewed on 2027-01-02. This reference lists buyer notifications documented by the platforms. Shipping, tracking, delivery, and pickup are distinct events. Available channels may depend on the carrier, seller, account settings, and delivery method. “Unconfirmed” means the public documentation does not identify a channel for that event.

| Platform              | Shipping or tracking                                                                                                                                                         | Pickup or delivery                                                                                                                   | Sources                                                                                                                  |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Shopee Taiwan         | Integrated carriers support tracking through the app, SMS, or order details. Email preferences include order updates. Shipping emails for individual events are unconfirmed. | Shopee store-to-store primarily uses app push. Eligible orders can also receive LINE alerts, and some pickup options send SMS.       | [Tracking][shopee-tracking], [email settings][shopee-email], [pickup SMS][shopee-sms], [LINE pickup alerts][shopee-line] |
| momo                  | Support documentation lists push notifications and email after dispatch. Tracking is available in the account.                                                               | Convenience-store arrivals can trigger push notifications, SMS, and email.                                                           | [Support documentation][momo]                                                                                            |
| PChome 24h            | Orders and tracking are available in the customer center. Shipping notification channels are unconfirmed.                                                                    | Official delivery information lists 7-ELEVEN and FamilyMart pickup. Arrival notification channels are unconfirmed.                   | [Customer center][pchome-center], [delivery information][pchome-delivery]                                                |
| Yahoo Shopping Taiwan | The platform emails a shipping notice when it dispatches the order.                                                                                                          | Convenience-store pickup uses email. Arrival alerts can also use LINE or SMS when the buyer cannot receive them through LINE.        | [Shopping terms][yahoo-terms], [store pickup][yahoo-pickup], [LINE arrival alerts][yahoo-line]                           |
| Books.com.tw          | Official help lists shipping emails and app push notifications.                                                                                                              | Eligible 7-ELEVEN express pickup orders receive email first. SMS follows if the parcel is still uncollected four days after arrival. | [Express pickup][books-express], [mobile help][books-mobile]                                                             |
| Coupang Taiwan        | Parcel updates arrive through the official app or LINE account, and tracking is available in the app.                                                                        | Delivery updates use the official app or LINE. A universal delivery email or SMS policy is unconfirmed.                              | [Notification channels][coupang-channels], [delivery and tracking][coupang-tracking]                                     |
| Rakuten Taiwan        | Sellers ship orders, and the platform emails tracking details after dispatch.                                                                                                | Pickup and delivery notices depend on the seller and carrier. A common policy is unconfirmed.                                        | [Delivery and tracking][rakuten]                                                                                         |
| Ruten                 | Sellers can send a shipping notice from order management. The delivery channel for that notice is unconfirmed.                                                               | The platform's shipping and payment guide lists SMS and email for convenience-store arrivals.                                        | [Dispatch workflow][ruten-shipping], [shipping and payment guide][ruten-pickup]                                          |
| Pinkoi                | Buyers receive a shipping email after the designer marks the order as shipped.                                                                                               | Official guidance lists email, app push, and SMS for convenience-store pickup. Other options depend on the designer and carrier.     | [Shipping email][pinkoi-email], [store pickup][pinkoi-pickup], [tracking][pinkoi-tracking]                               |
| 7-ELEVEN 賣貨便       | Buyers can open tracking from order details. Shipping notification channels are unconfirmed.                                                                                 | The terms list arrival SMS, and the help center also lists email.                                                                    | [Help center][myship-help], [terms of service][myship-terms]                                                             |

## Import into Parcel OS

- Gmail is the only automatic import source at this stage. The table lists the channels each store uses. Parcel OS verifies individual email formats against sample messages before supporting them.
- Paste SMS, app, or LINE notification text into the [dashboard](https://parcel.chuen666666.com/parcels/?lang=en), or paste or select a screenshot to extract its text. Review the extracted fields before saving. For updates available only in order details, copy the relevant text from that page.
- Keep the merchant, order or tracking identifier, date, and status for review. Use de-identified examples when reporting a parsing issue. Remove names, phone numbers, addresses, and pickup codes.

[shopee-tracking]: https://help.shopee.tw/portal/4/article/79983
[shopee-email]: https://help.shopee.tw/portal/4/article/79992
[shopee-sms]: https://help.shopee.tw/portal/4/article/80207
[shopee-line]: https://help.shopee.tw/portal/4/article/124142
[momo]: https://rules.momo.com.tw/standard/00012/
[pchome-center]: https://24h.pchome.com.tw/vip
[pchome-delivery]: https://ecvip.pchome.com.tw/web/pages/24hHelp.htm
[yahoo-terms]: https://tw.help.yahoo.com/kb/SLN29061.html
[yahoo-pickup]: https://tw.help.yahoo.com/kb/shopping-mall-web/%E8%B6%85%E5%95%86%E5%8F%96%E8%B2%A8-sln29047.html
[yahoo-line]: https://tw.help.yahoo.com/kb/shopping-mall-android/%E7%82%BA%E4%BB%80%E9%BA%BC%E6%9C%83%E6%94%B6%E5%88%B0Yahoo%E8%B3%BC%E7%89%A9%E4%B8%AD%E5%BF%83%E7%94%A8-LINE-%E7%99%BC%E9%80%81%E7%9A%84%E8%A8%8A%E6%81%AF%EF%BC%9F-sln36074.html
[books-express]: https://www.books.com.tw/activity/24hr/24hr.html
[books-mobile]: https://www.books.com.tw/web/sys_qalist/qa_1_9
[coupang-channels]: https://tw.coupangcorp.com/archives/6205/
[coupang-tracking]: https://tw.coupangcorp.com/archives/6381/
[rakuten]: https://support.rakuten.com.tw/hc/zh-tw/articles/900004928026
[ruten-shipping]: https://pub.ruten.com.tw/mybidsystem/page6-3.htm
[ruten-pickup]: https://pub.ruten.com.tw/flow_integr_serv/10.html
[pinkoi-email]: https://pinkoi.zendesk.com/hc/zh-tw/articles/115003414293
[pinkoi-pickup]: https://blog.pinkoi.com/tw/become-designer/1gssvc-o/
[pinkoi-tracking]: https://pinkoi.zendesk.com/hc/zh-tw/articles/360014710273
[myship-help]: https://myship.7-11.com.tw/Home/HelpCenter
[myship-terms]: https://myship.7-11.com.tw/Home/TermsOfServicePolicy
