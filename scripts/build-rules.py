"""Builds database.rules.json (Realtime Database security rules).

Edit the rules HERE, then run from the project root:
    python3 scripts/build-rules.py
    firebase deploy --only database
"""
import json
ADMIN = "(auth != null && root.child('roles').child(auth.uid).val() === 'admin')"
AUTH = "auth != null"
NE = "newData.child('entityId').val() + ''"
DE = "data.child('entityId').val() + ''"
def owner_of(e):
    return "root.child('entities').child(" + e + ").child('ownerUid').val() === auth.uid"
O_NE = owner_of(NE); O_DE = owner_of(DE); O_Q = owner_of('query.equalTo'); O_E = owner_of('$entityId')
def approved(e):
    return "root.child('entityStatus').child(" + e + ").child('status').val() === 'approved'"
# entity of the offer a new booking is for ('' or missing = platform offer, always bookable)
PLACE_E = "root.child('offered-places').child(newData.child('placeId').val() + '').child('entityId')"
BOOKABLE = f"(!{PLACE_E}.exists() || {PLACE_E}.val() === '' || " + approved(PLACE_E + ".val()") + ")"
STATUS_IDS = "/^(pending|approved|suspended)$/"
RAFFLE_OF_NEW = "root.child('raffles').child(newData.child('raffleId').val() + '')"
# ways to pay outside the app (entities/{id}/payOptions and platformPay): known keys, short text
PAY_OPTIONS = {
  "cash": {".validate": "newData.isBoolean()"},
  "mpesa": {".validate": "newData.isString() && newData.val().matches(/^[0-9+ ]{0,20}$/)"},
  "emola": {".validate": "newData.isString() && newData.val().matches(/^[0-9+ ]{0,20}$/)"},
  "mkesh": {".validate": "newData.isString() && newData.val().matches(/^[0-9+ ]{0,20}$/)"},
  "bank": {".validate": "newData.isString() && newData.val().length <= 300"},
  "other": {".validate": "newData.isString() && newData.val().length <= 300"},
  "$other": {".validate": False}
}
PROFILE_TYPES = ['guest', 'host', 'organizer', 'employer', 'provider', 'health', 'school', 'faith', 'institution']
CONTENT = ['events','jobListings','healthcare','education','faith','historic','authorities','localServices']
rules = {
 ".read": False, ".write": False,
 "roles": {".read": ADMIN, ".write": ADMIN, "$uid": {".read": f"{AUTH} && auth.uid === $uid"}},
 "users": {".read": ADMIN, "$uid": {".read": f"({AUTH} && auth.uid === $uid) || {ADMIN}", ".write": f"({AUTH} && auth.uid === $uid) || {ADMIN}",
   "profileType": {".validate": "newData.isString() && newData.val().matches(/^(" + "|".join(PROFILE_TYPES) + ")?$/)"},
   # Company/institution behind a non-guest account (src/app/shared/profile/organization.ts).
   "organization": {".validate": "newData.child('name').isString() && newData.child('name').val().length >= 2 && newData.child('name').val().length <= 200"
                                 " && newData.child('representative/name').isString() && newData.child('representative/name').val().length >= 2"
                                 " && newData.child('representative/phone').isString() && newData.child('phone').isString()"}}},
 "offered-places": {
   ".read": True, ".indexOn": ["userId", "entityId"],
   "$placeId": {
     ".write": f"{ADMIN} || ({AUTH} && ((!data.exists() && newData.child('userId').val() === auth.uid && {O_NE} && root.child('entityStatus').child({NE}).child('status').val() !== 'suspended') || (data.exists() && data.child('userId').val() === auth.uid)))",
     ".validate": "!newData.exists() || (newData.hasChildren(['title', 'price', 'userId', 'entityId']) && newData.child('price').isNumber() && newData.child('price').val() > 0 && (!newData.child('rooms').exists() || (newData.child('rooms').isNumber() && newData.child('rooms').val() >= 0 && newData.child('rooms').val() <= 10000)) && (!newData.child('roomType').exists() || newData.child('roomType').val().matches(/^[a-z]{0,20}$/)) && (!newData.child('bedType').exists() || newData.child('bedType').val().matches(/^[a-z]{0,20}$/)) && (!newData.child('beds').exists() || (newData.child('beds').isNumber() && newData.child('beds').val() >= 0 && newData.child('beds').val() <= 20000)) && (!newData.child('currency').exists() || newData.child('currency').val().matches(/^[A-Z]{3}$/)) && (!data.exists() || newData.child('userId').val() === data.child('userId').val()))"
   }
 },
 "bookings": {
   ".read": f"{ADMIN} || ({AUTH} && query.orderByChild === 'userId' && query.equalTo === auth.uid) || ({AUTH} && query.orderByChild === 'entityId' && query.equalTo != null && {O_Q})",
   ".indexOn": ["userId", "entityId"],
   "$bookingId": {
     ".read": f"{ADMIN} || ({AUTH} && (data.child('userId').val() === auth.uid || {O_DE}))",
     ".write": f"{ADMIN} || ({AUTH} && ((!data.exists() && newData.child('userId').val() === auth.uid) || (data.exists() && data.child('userId').val() === auth.uid && data.child('paymentStatus').val() !== 'paid')))",
     ".validate": "!newData.exists() || (newData.hasChildren(['userId', 'placeId', 'bookedFrom', 'bookedTo']) && (data.exists() || " + BOOKABLE + ") && (newData.child('paymentStatus').val() !== 'paid' || data.child('paymentStatus').val() === 'paid') && (!newData.child('capacityCounted').exists() || newData.child('capacityCounted').val() === data.child('capacityCounted').val()) && (!data.child('capacityCounted').exists() || (newData.child('bookedFrom').val() === data.child('bookedFrom').val() && newData.child('bookedTo').val() === data.child('bookedTo').val() && newData.child('guestNumber').val() === data.child('guestNumber').val() && newData.child('placeId').val() === data.child('placeId').val())) && (!newData.child('roomsTaken').exists() || newData.child('roomsTaken').val() === data.child('roomsTaken').val()) && (!newData.child('rooms').exists() || (newData.child('rooms').isNumber() && newData.child('rooms').val() >= 0 && newData.child('rooms').val() <= 500)) && (!newData.child('discountPercent').exists() || (newData.child('discountPercent').isNumber() && newData.child('discountPercent').val() >= 0 && newData.child('discountPercent').val() <= 90)) && (!data.exists() || (newData.child('userId').val() === data.child('userId').val() && newData.child('discountPercent').val() === data.child('discountPercent').val() && newData.child('blocked').val() === data.child('blocked').val())))"
   }
 },
 "occupancy": {".read": True, ".write": ADMIN},
 "platformPay": dict({".read": True, ".write": ADMIN}, **PAY_OPTIONS),
 "licenseKeys": {".indexOn": ["createdAt"]},
 "bookingGuests": {"$bookingId": {
   ".read": f"{ADMIN} || ({AUTH} && root.child('bookings').child($bookingId).child('userId').val() === auth.uid)",
   ".write": f"{ADMIN} || ({AUTH} && root.child('bookings').child($bookingId).child('userId').val() === auth.uid)"}},
 "payments": {".read": ADMIN, "$reference": {".read": f"{AUTH} && data.child('uid').val() === auth.uid"}},
 "paymentProofs": {"$uid": {".read": f"({AUTH} && auth.uid === $uid) || {ADMIN}", ".write": f"({AUTH} && auth.uid === $uid) || {ADMIN}"}},
 "createbooking": {".read": ADMIN, "$id": {".write": f"{AUTH} && !data.exists()"}},
 "menuItems": {".read": True, "$placeId": {".write": f"{ADMIN} || ({AUTH} && root.child('offered-places').child($placeId).child('userId').val() === auth.uid)"}},
 "mealOrders": {".read": ADMIN, ".indexOn": ["placeId", "reservationId"], "$orderId": {
   ".read": f"{AUTH} && (root.child('bookings').child(data.child('reservationId').val() + '').child('userId').val() === auth.uid || root.child('offered-places').child(data.child('placeId').val() + '').child('userId').val() === auth.uid)",
   ".write": f"{ADMIN} || ({AUTH} && !data.exists() && root.child('bookings').child(newData.child('reservationId').val() + '').child('userId').val() === auth.uid)"}},
 "entities": {
   ".read": True, ".indexOn": ["ownerUid", "slug"],
   "$entityId": {
     # Central control: the owner edits its own entity but never deletes it or hands it to someone
     # else (a deleted entity could come back without its suspension). Only Stay+ admins do that.
     ".write": f"{ADMIN} || ({AUTH} && ((!data.exists() && newData.child('ownerUid').val() === auth.uid) || (data.child('ownerUid').val() === auth.uid && newData.exists() && newData.child('ownerUid').val() === auth.uid)))",
     ".validate": "!newData.exists() || (newData.hasChildren(['ownerUid', 'name', 'slug']) && (!newData.child('currency').exists() || newData.child('currency').val().matches(/^[A-Z]{3}$/)) && newData.child('name').isString() && newData.child('name').val().length >= 2 && newData.child('name').val().length <= 80 && newData.child('slug').isString() && newData.child('slug').val().matches(/^[a-z0-9-]{1,40}$/) && (!newData.child('logo').exists() || (newData.child('logo').isString() && newData.child('logo').val().length < 400000)) && (!data.exists() || newData.child('ownerUid').val() === data.child('ownerUid').val()) && (data.exists() || (newData.child('termsVersion').isString() && newData.child('termsAcceptedAt').isString())))",
     "payOptions": PAY_OPTIONS
   }
 },
 "entityDomains": {
   ".read": True,
   "$domain": {
     ".write": f"{ADMIN} || ({AUTH} && ((newData.exists() && " + owner_of("newData.val() + ''") + " && (!data.exists() || data.val() === newData.val()) && root.child('subscriptions').child(newData.val() + '').child('plan').val() === 'premium') || (!newData.exists() && " + owner_of("data.val() + ''") + ")))",
     ".validate": "!newData.exists() || (newData.isString() && root.child('entities').child(newData.val()).exists() && $domain.matches(/^[a-z0-9-]+(,[a-z0-9-]+)+$/))"
   }
 },
 "subscriptions": {".read": AUTH, ".write": ADMIN},
 "featuredEntities": {".read": True, ".write": ADMIN},
 "clientUsage": {"$uid": {".read": f"({AUTH} && auth.uid === $uid) || {ADMIN}"}},
 "entityUsage": {".read": True},
 # Packs bought / ads watched (written only by the Cloud Functions): the client or the entity owner reads.
 "planExtras": {"$id": {".read": f"({AUTH} && (auth.uid === $id || " + owner_of('$id') + f")) || {ADMIN}"}},
 "planPayments": {".read": ADMIN, "$reference": {".read": f"{AUTH} && data.child('uid').val() === auth.uid"}},
 "adRewards": {"$uid": {".read": f"{AUTH} && auth.uid === $uid"}},
 # Integration API: settings (owner), DHIS2 password (owner writes, NOBODY reads: only the server).
 # apiKeys, apiKeyIndex and planLocks have no rule: only the Cloud Functions touch them.
 "entityIntegrations": {"$entityId": {
   ".read": f"{ADMIN} || ({AUTH} && " + owner_of('$entityId') + ")",
   ".write": f"{AUTH} && " + owner_of('$entityId'),
   "dhis2": {"url": {".validate": "newData.isString() && newData.val().length <= 300 && newData.val().matches(/^https:\\/\\//)"}}}},
 "entitySecrets": {"$entityId": {".read": False, ".write": f"{AUTH} && " + owner_of('$entityId')}},
 "premiumRequests": {".read": ADMIN, "$requestId": {
   ".write": f"{ADMIN} || ({AUTH} && !data.exists() && newData.child('requestedBy').val() === auth.uid && newData.child('status').val() === 'pending')"}},
 "chats": {
   ".read": f"{ADMIN} || ({AUTH} && (query.orderByChild === 'clientUid' || query.orderByChild === 'ownerUid') && query.equalTo === auth.uid)",
   ".indexOn": ["clientUid", "ownerUid"],
   "$chatId": {
     ".read": f"{ADMIN} || ({AUTH} && (data.child('clientUid').val() === auth.uid || data.child('ownerUid').val() === auth.uid))",
     ".write": f"{ADMIN} || ({AUTH} && ((!data.exists() && (newData.child('clientUid').val() === auth.uid || newData.child('ownerUid').val() === auth.uid) && $chatId === newData.child('clientUid').val() + '_' + newData.child('entityId').val() && root.child('entities').child({NE}).child('ownerUid').val() === newData.child('ownerUid').val()) || (data.exists() && newData.exists() && (data.child('clientUid').val() === auth.uid || data.child('ownerUid').val() === auth.uid) && newData.child('clientUid').val() === data.child('clientUid').val() && newData.child('ownerUid').val() === data.child('ownerUid').val() && newData.child('entityId').val() === data.child('entityId').val())))"
   }
 },
 "chatMessages": {"$chatId": {
   ".read": f"{ADMIN} || ({AUTH} && (root.child('chats').child($chatId).child('clientUid').val() === auth.uid || root.child('chats').child($chatId).child('ownerUid').val() === auth.uid))",
   "$messageId": {
     ".write": f"{ADMIN} || ({AUTH} && !data.exists() && newData.child('sender').val() === auth.uid && (root.child('chats').child($chatId).child('clientUid').val() === auth.uid || root.child('chats').child($chatId).child('ownerUid').val() === auth.uid))",
     ".validate": "!newData.exists() || (newData.hasChildren(['sender', 'text', 'at']) && newData.child('text').isString() && newData.child('text').val().length > 0 && newData.child('text').val().length <= 1000)"
   }}},
 "ratings": {
   ".read": True, ".indexOn": ["placeId", "entityId", "uid"],
   "$bookingId": {
     ".write": f"{ADMIN} || ({AUTH} && !data.exists() && newData.child('uid').val() === auth.uid && root.child('bookings').child($bookingId).child('userId').val() === auth.uid && newData.child('placeId').val() === root.child('bookings').child($bookingId).child('placeId').val() && newData.child('entityId').val() === root.child('bookings').child($bookingId).child('entityId').val())",
     ".validate": "!newData.exists() || (newData.child('stars').isNumber() && newData.child('stars').val() >= 1 && newData.child('stars').val() <= 5 && (!newData.child('comment').exists() || (newData.child('comment').isString() && newData.child('comment').val().length <= 500)))"
   }
 },
 "raffles": {
   ".read": f"{ADMIN} || ({AUTH} && query.orderByChild === 'entityId' && query.equalTo != null && {O_Q})",
   ".indexOn": ["entityId"],
   "$raffleId": {
     ".read": f"{ADMIN} || ({AUTH} && data.child('ownerUid').val() === auth.uid)",
     ".write": f"{ADMIN} || ({AUTH} && ((!data.exists() && newData.child('ownerUid').val() === auth.uid && {O_NE} && newData.child('status').val() === 'open') || (data.exists() && data.child('ownerUid').val() === auth.uid && data.child('status').val() !== 'drawn' && (!newData.exists() || (newData.child('ownerUid').val() === auth.uid && newData.child('entityId').val() === data.child('entityId').val() && newData.child('discountPercent').val() === data.child('discountPercent').val())))))",
     ".validate": "!newData.exists() || (newData.hasChildren(['entityId', 'ownerUid', 'title', 'discountPercent', 'status']) && newData.child('discountPercent').isNumber() && newData.child('discountPercent').val() >= 1 && newData.child('discountPercent').val() <= 90)"
   }
 },
 "promotions": {
   ".read": f"{ADMIN} || ({AUTH} && query.orderByChild === 'uid' && query.equalTo === auth.uid)",
   ".indexOn": ["uid", "entityId"],
   "$promoId": {
     ".read": f"{ADMIN} || ({AUTH} && (data.child('uid').val() === auth.uid || {O_DE}))",
     ".write": f"{ADMIN} || ({AUTH} && !data.exists() && {O_NE} && {RAFFLE_OF_NEW}.child('ownerUid').val() === auth.uid && newData.child('discountPercent').val() === {RAFFLE_OF_NEW}.child('discountPercent').val()) || ({AUTH} && data.exists() && data.child('uid').val() === auth.uid && newData.child('uid').val() === data.child('uid').val() && newData.child('entityId').val() === data.child('entityId').val() && newData.child('discountPercent').val() === data.child('discountPercent').val() && newData.child('validUntil').val() === data.child('validUntil').val() && newData.child('used').val() === true)"
   }
 },
 "ads": {".read": True, ".write": ADMIN},
 # Governance (src/app/shared/saas/governance.ts): public status of each entity, written by admins and the server.
 "entityStatus": {".read": True, "$entityId": {".write": ADMIN,
   ".validate": "!newData.exists() || (newData.child('status').isString() && newData.child('status').val().matches(" + STATUS_IDS + "))"}},
 "governance": {"settings": {".read": True, ".write": ADMIN}},
 # A signed-in client flags an offer; only the administrators read and resolve.
 "complaints": {".read": ADMIN, ".indexOn": ["status", "entityId"], "$id": {
   ".write": f"{ADMIN} || ({AUTH} && !data.exists() && newData.child('uid').val() === auth.uid && newData.child('status').val() === 'open')",
   ".validate": "newData.hasChildren(['placeId', 'uid', 'reason', 'status', 'createdAt']) && newData.child('reason').val().matches(/^(fake|wrongInfo|price|unsafe|diet|other)$/) && (!newData.child('text').exists() || (newData.child('text').isString() && newData.child('text').val().length <= 500))"}},
 # Who did what: administrators add entries, nobody edits or deletes them (the server writes too).
 "auditLog": {".read": ADMIN, ".indexOn": ["at"], "$id": {
   ".write": f"{ADMIN} && !data.exists() && newData.child('by').val() === auth.uid",
   ".validate": "newData.hasChildren(['at', 'by', 'action']) && newData.child('action').isString() && newData.child('action').val().length <= 60"}},
 "signedReports": {"$entityId": {
   ".read": f"{ADMIN} || ({AUTH} && {O_E})",
   "$reportId": {".write": f"!data.exists() && ({ADMIN} || ({AUTH} && {O_E}))"}}}
}
# who may publish in each section (same table as src/app/shared/profile/profile-types.ts)
PROFILE_NODES = {'events': ['organizer'], 'jobListings': ['employer'], 'localServices': ['provider'],
                 'healthcare': ['health'], 'education': ['school'], 'faith': ['faith'],
                 'authorities': ['institution'], 'historic': ['institution']}
NAME_KEY = {'events': 'title', 'jobListings': 'title'}
def item_rule(node):
    kinds = ' || '.join(f"root.child('users').child(auth.uid).child('profileType').val() === '{k}'" for k in PROFILE_NODES[node])
    name = NAME_KEY.get(node, 'name')
    return {
      ".write": f"{ADMIN} || ({AUTH} && ({kinds}) && (!data.exists() || data.child('ownerUid').val() === auth.uid) && (!newData.exists() || newData.child('ownerUid').val() === auth.uid))",
      ".validate": f"!newData.exists() || (newData.child('{name}').isString() && newData.child('{name}').val().length >= 2 && newData.child('{name}').val().length <= 200 && (!newData.child('ownerUid').exists() || newData.child('ownerUid').isString()))"
    }
for c in CONTENT:
    rules[c] = {".read": True, ".write": ADMIN}
    if c in PROFILE_NODES:
        rules[c]["$category" if c == 'localServices' else "$id"] = (
            {"$id": item_rule(c), ".validate": "$category.matches(/^[a-z_]{1,30}$/)"} if c == 'localServices' else item_rule(c))
open('database.rules.json','w').write(json.dumps({"rules": rules}, indent=2, ensure_ascii=False) + '\n')
fj = json.load(open('firebase.json'))
fj['database'] = {"rules": "database.rules.json"}
open('firebase.json','w').write(json.dumps(fj, indent=2) + '\n')
print('ok')
