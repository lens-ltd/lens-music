# DDEX schemas

Every generated message is validated against these files before it is packaged.

| File | Source | Version |
| --- | --- | --- |
| `release-notification.xsd` | `http://service.ddex.net/xml/ern/43/release-notification.xsd` | ERN 4.3 |
| `allowed-value-sets.xsd` | `http://ddex.net/xml/allowed-value-sets/allowed-value-sets.xsd` | AvsVersionId 12 |

One line differs from the published ERN schema: the `schemaLocation` of its
`xs:import` points at the local `allowed-value-sets.xsd` instead of the URL, so
validation never needs the network.

To update, download both files again, reapply that change, set
`ERN_AVS_VERSION_ID` in `ddex-validator.service.ts` to the new `AvsVersionId`,
and run the golden-file tests.

The schemas are © Digital Data Exchange, LLC (DDEX). Using a DDEX standard
needs a DDEX implementation licence: https://ddex.net/implementation/implementation-licence/
