#!/usr/bin/env python3
"""Load the InduRental demo accounts and catalog through the normal product APIs."""

import argparse
import hashlib
import json
import mimetypes
import os
import re
import runpy
import secrets
import sys
import tempfile
import uuid
from pathlib import Path
from urllib.parse import urlencode, urlsplit

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
helpers = runpy.run_path(str(ROOT / "backend/CatalogService/scripts/seed-catalog.py"))
Api, ApiError, upload, upload_many = (helpers[name] for name in ("Api", "ApiError", "upload", "upload_many"))
AUTH = "/api/v1/auth"
CATALOG = "/api/v1/catalog"
INVENTORY = "/api/v1/inventory"
ACCOUNTS = {
    "admin": ("admin", "Quản trị InduRental"),
    "site": ("congtruong", "Quản lý kho công trường"),
    "tools": ("dungcu", "Quản lý kho dụng cụ"),
    "earth": ("khoanphutay", "Quản lý thiết bị thi công nền"),
    "lift": ("khodongphuong", "Quản lý thiết bị nâng hạ"),
    "power": ("khoviettan", "Quản lý thiết bị nguồn"),
    "service": ("khominhvuc", "Quản lý thiết bị bảo trì"),
    "renter": ("khachthue", "Khách thuê mẫu"),
    "site-renter": ("khachcongtruong", "Khách công trường mẫu"),
}
WAREHOUSES = {
    "site": ("Công ty Cổ phần Thiết bị Công trình Đan Trường", "Phường Thủ Đức", "26824", 10.848, 106.758),
    "tools": ("Công ty TNHH Cơ điện Công nghiệp Nam Kết", "Phường Bình Dương", "25760", 10.98, 106.651),
    "earth": ("Công ty TNHH Máy Công trình An Phú Tây", "Xã Hóc Môn", "27559", 10.885, 106.587),
    "lift": ("Công ty TNHH Thiết bị Nâng hạ Đông Phương Khang", "Phường Bình Tân", "27442", 10.76, 106.595),
    "power": ("Công ty Cổ phần Giải pháp Nguồn điện Việt Tân Phát", "Phường Tân Đông Hiệp", "25945", 10.912, 106.752),
    "service": ("Công ty TNHH Kỹ thuật Công nghiệp Minh Vực", "Xã Nhà Bè", "27655", 10.672, 106.729),
}
SUPPLIER_DESCRIPTIONS = {
    "site": "Máy đào, xúc lật và thiết bị phụ trợ dành cho thi công nền, đào móng và bốc xếp tại công trường.",
    "tools": "Dụng cụ điện, máy hàn, máy bơm và thiết bị cơ động cho lắp đặt và bảo trì nhà xưởng.",
    "earth": "Xe lu, đầm bàn đảo chiều, máy xúc lật và xe nâng phục vụ thi công nền và bãi tập kết vật liệu.",
    "lift": "Xe nâng pallet, xe nâng kệ, sàn nâng cắt kéo và cần nâng người cho kho vận và thi công trên cao.",
    "power": "Máy phát điện diesel và máy nén khí trục vít phục vụ các công trường cần nguồn lưu động.",
    "service": "Máy bơm thoát nước, thiết bị cắt sàn và tổ hàn động cơ cho thi công, sửa chữa và bảo trì.",
}
GALLERY_VIEWS = ("side", "rear", "mechanical", "controls")
SOLD_OUT_MODELS = {
    "excavator", "forklift", "welder", "mikasa-mvc80", "wacker-dpu",
    "hamm-hd12", "genie-gs1932", "denyo-dca60", "airman-pds185", "honda-wt30",
}


class FileUpload:
    """Adapt a named demo asset to the catalog seeder's multipart uploader."""

    def __init__(self, path):
        self.path = path
        self.content = path.read_bytes()

    def next(self, label):
        return self.path.name, mimetypes.guess_type(self.path)[0], self.content


def upload_file(api, path, purpose):
    file = FileUpload(path)
    checksum = hashlib.sha256(file.content).hexdigest()
    key = uuid.uuid5(uuid.NAMESPACE_URL, f"indurental/demo/{purpose}/{checksum}")
    return upload(api, file, purpose, str(key))


def gallery_paths(item):
    return [HERE / "images" / f"{item['image']}-{view}.webp" for view in GALLERY_VIEWS]


def upload_gallery(api, item):
    paths = gallery_paths(item)
    if not all(path.is_file() for path in paths):
        return []
    files = [FileUpload(path).next(path.stem) for path in paths]
    fingerprints = "/".join(hashlib.sha256(content).hexdigest() for _, _, content in files)
    key = uuid.uuid5(uuid.NAMESPACE_URL, f"indurental/gallery/{item['image']}/{fingerprints}")
    return upload_many(api, files, str(key))


def get_optional(api, path):
    try:
        return api.request("GET", path)
    except ApiError as error:
        if error.status != 404:
            raise
        return None


def read_credentials(path, base_url):
    accounts = {}
    if path.exists():
        if path.stat().st_mode & 0o077:
            raise SystemExit(f"Credential file must be private: {path}")
        data = json.loads(path.read_text())
        if data["baseUrl"] != base_url:
            raise SystemExit("Credentials belong to another deployment. Use a different file.")
        accounts = data["accounts"]
    missing = {
        role: {"email": f"{local_part}@demo.indurental.example", "password": f"A9!{secrets.token_urlsafe(26)}"}
        for role, (local_part, _) in ACCOUNTS.items() if role not in accounts
    }
    if missing:
        accounts.update(missing)
        with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, prefix=f".{path.name}.", delete=False) as output:
            json.dump({"baseUrl": base_url, "accounts": accounts}, output, indent=2)
            output.write("\n")
        os.replace(output.name, path)
    return accounts


def seed_accounts(base_url, creds, creation_key):
    sessions = {}
    for role, (_, name) in ACCOUNTS.items():
        api = Api(base_url)
        credentials = creds[role]
        if role != "admin" or creation_key:
            path = f"{AUTH}/admins" if role == "admin" else f"{AUTH}/register"
            headers = {"X-Admin-Creation-Key": creation_key} if role == "admin" else None
            try:
                api.request("POST", path, {**credentials, "fullName": name}, headers)
            except ApiError as error:
                if error.status != 409:
                    raise
        api.login(credentials["email"], credentials["password"])
        me = api.request("GET", f"{AUTH}/users/me")
        if role == "admin" and "admin" not in me["roles"]:
            raise SystemExit("Seed admin is missing the platform administrator role.")
        if role != "admin" and "admin" in me["roles"]:
            raise SystemExit(f"Unexpected administrator role for {role}.")
        print(f"Account ready: {role}")
        sessions[role] = api
    return sessions


def seed_supplier(admin, owner, role, credentials, index, contact):
    name, ward, ward_code, lat, lng = WAREHOUSES[role]
    name = contact.get("name", name)
    slug = f"indurental-demo-{role}"
    org = owner.request("GET", f"{AUTH}/organizations/mine")
    if org is None:
        document = upload_file(owner, HERE / "sample-profile.pdf", "profile")
        owner.request("POST", f"{AUTH}/organizations/register", {
            "name": name, "slug": slug, "type": 1,
            "taxCode": f"000000000{index}", "legalRepresentativeName": ACCOUNTS[role][1],
            "legalRepresentativeCitizenId": f"00000000000{index}",
            "contactEmail": credentials["email"], "contactPhone": f"000000000{index}",
            "address": contact.get("address", ward), "province": "Thành phố Hồ Chí Minh", "ward": ward,
            "description": SUPPLIER_DESCRIPTIONS[role],
            "businessLicenseDocumentMediaId": document,
        })
        org = owner.request("GET", f"{AUTH}/organizations/mine")
    if org["slug"] != slug:
        raise SystemExit(f"Owner {role} is attached to a different organization.")
    if str(org["status"]).lower() in {"0", "pending"}:
        admin.request("PATCH", f"{AUTH}/admin/organizations/{org['id']}/approve")
    elif str(org["status"]).lower() not in {"1", "active"}:
        raise SystemExit(f"Demo organization {slug} is in status {org['status']}.")

    logo_path = HERE / "images" / f"supplier-{role}.webp"
    logo_id = org.get("logoMediaId")
    if not logo_id and logo_path.is_file():
        logo_id = upload_file(admin, logo_path, f"supplier-{role}")
    current_address = org.get("address")
    if current_address == "Kho minh họa InduRental":
        current_address = ward
    profile = {
        "name": name, "logoMediaId": logo_id,
        "contactEmail": contact.get("email", org.get("contactEmail")),
        "contactPhone": contact.get("phone", org.get("contactPhone")),
        "address": contact.get("address", current_address),
        "province": org.get("province"), "ward": org.get("ward"),
        "website": contact.get("website", org.get("website")),
        "description": SUPPLIER_DESCRIPTIONS[role],
    }
    if any(org.get(key) != value for key, value in profile.items()):
        admin.request("PUT", f"{AUTH}/admin/organizations/{org['id']}", profile)

    owner.login(credentials["email"], credentials["password"])
    me = owner.request("GET", f"{AUTH}/users/me")
    if not any(org["slug"] == slug and org["roleName"].casefold() == "owner" for org in me["organizations"]):
        raise SystemExit(f"Owner membership could not be verified for {slug}.")

    warehouse_path = f"{INVENTORY}/warehouse/me"
    warehouse = get_optional(owner, warehouse_path)
    if not warehouse:
        owner.request("PUT", warehouse_path, {
            "addressDetail": f"Kho thiết bị, {ward}",
            "provinceCode": "79", "wardCode": ward_code,
            "latitude": lat, "longitude": lng, "initializeOnly": True,
        })
    policy_path = f"{warehouse_path}/delivery-policy"
    policy = get_optional(owner, policy_path)
    hours = {"openTime": "07:30", "closeTime": "17:30", "closedDays": [0]}
    if not policy or policy.get("operatingHours") != hours or not policy.get("isPickupEnabled"):
        owner.request("PUT", policy_path, {
            "isPickupEnabled": True,
            "operatingHours": hours,
            "deliveryZones": [],
            "expectedVersion": policy.get("version") if policy else None,
        })
    print(f"Organization and warehouse ready: {name}")


def find_catalog_record(admin, endpoint, keyword, key, value):
    params = urlencode({"keyword": keyword, "pageSize": 50})
    items = admin.request("GET", f"{endpoint}?{params}")["items"]
    return next((item for item in items if item[key].casefold() == value.casefold()), None)


def seed_catalog(admin, products):
    categories = {c["name"]: c["id"] for c in admin.request("GET", f"{CATALOG}/categories")}
    brand_ids, type_versions, catalog_ids = {}, {}, {}
    for item in products:
        brand = item["brand"]
        name = item["category"]
        code = "DEMO_" + item["code"]
        image = HERE / "images" / (item["image"] + ".webp")
        if brand not in brand_ids:
            slug = re.sub(r"[^a-z0-9]+", "-", brand.casefold()).strip("-")
            brand_record = find_catalog_record(admin, f"{CATALOG}/admin/brands", brand, "name", brand)
            if not brand_record:
                brand_record = admin.request("POST", f"{CATALOG}/brands", {
                    "code": slug.upper(), "name": brand, "slug": slug,
                })
            brand_ids[brand] = brand_record["id"]
        if code in type_versions and name in categories:
            catalog_ids[item["image"]] = (brand_ids[brand], *type_versions[code])
            continue
        image_id = None
        if name not in categories:
            image_id = upload_file(admin, image, item["image"])
            category = admin.request("POST", f"{CATALOG}/categories", {
                "name": name,
                "description": " ".join(dict.fromkeys(
                    p["typeDescription"] for p in products if p["category"] == name
                )),
                "imageMediaId": image_id,
            })
            categories[name] = category["id"]

        fields = [
            {"key": key, "label": label, "unit": unit, "dataType": "number", "min": 0,
             "required": True, "filterable": True, "primary": i == 0, "displayOrder": i}
            for i, (key, label, unit, _) in enumerate(item["specs"])
        ]
        types = f"{CATALOG}/equipment-types"
        item_type = find_catalog_record(admin, f"{CATALOG}/admin/equipment-types", code, "code", code)
        if not item_type:
            image_id = image_id or upload_file(admin, image, item["image"])
            item_type = admin.request("POST", types, {
                "code": code, "name": item["type"], "description": item["typeDescription"],
                "categoryIds": [categories[name]],
                "media": [{"mediaId": image_id, "displayOrder": 0, "isThumbnail": True}],
                "specSchema": {"fields": fields},
            })
        type_path = f"{types}/{item_type['id']}"
        public_schema = get_optional(admin, f"{type_path}/schema")
        if not public_schema:
            schemas = admin.request("GET", f"{type_path}/spec-schemas")
            published = next((s for s in schemas if s["status"].lower() == "published"), None)
            if not published:
                draft = next((s for s in schemas if s["status"].lower() == "draft"), None)
                if not draft:
                    draft = admin.request("POST", f"{type_path}/spec-schemas", {"fields": fields})
                admin.request("POST", f"{type_path}/spec-schemas/{draft['version']}/publish")
            if str(item_type["status"]).lower() != "published":
                admin.request("POST", f"{type_path}/publish")
            public_schema = admin.request("GET", f"{type_path}/schema")
        type_versions[code] = (item_type["id"], public_schema["schemaVersion"])
        catalog_ids[item["image"]] = (brand_ids[brand], *type_versions[code])
        print(f"Catalog ready: {item['type']}")
    return catalog_ids


def owner_listings(sessions, roles=WAREHOUSES):
    path = f"{INVENTORY}/equipment-listings?pageSize=50"
    return {
        role: {(item["name"], item["model"]): item for item in sessions[role].request("GET", path)["items"]}
        for role in roles
    }


def attach_gallery(api, listing_path, listing, item):
    existing_ids = [media["id"] for media in listing["media"]]
    if len(existing_ids) >= 5:
        return
    gallery_ids = upload_gallery(api, item)
    if gallery_ids:
        all_ids = list(dict.fromkeys([*existing_ids, *gallery_ids]))
        api.request("PATCH", listing_path, {"mediaIds": all_ids})


def seed_galleries(sessions, products):
    known = owner_listings(sessions, dict.fromkeys(item["owner"] for item in products))
    for item in products:
        owner = item["owner"]
        api = sessions[owner]
        listing = known[owner].get((item["name"], item["model"]))
        if not listing:
            raise SystemExit(f"Listing must exist before attaching its gallery: {item['name']}")
        path = f"{INVENTORY}/equipment-listings/{listing['id']}"
        attach_gallery(api, path, listing, item)
        public = api.request("GET", f"{INVENTORY}/public/equipment-listings/{listing['id']}")
        if not 5 <= len(public["media"]) <= 10:
            raise SystemExit(f"Gallery has {len(public['media'])} public photos for {item['name']}")
        print(f"Gallery ready: {item['name']} ({len(public['media'])} images)")


def seed_listings(sessions, products, catalog):
    root = f"{INVENTORY}/equipment-listings"
    known = owner_listings(sessions, dict.fromkeys(
        role for item in products
        for role in (item["owner"], item.get("previousOwner"))
        if role
    ))
    references = {}
    for item in products:
        api = sessions[item["owner"]]
        brand_id, type_id, version = catalog[item["image"]]
        spec_values = {key: value for key, _, _, value in item["specs"]}
        identity = (item["name"], item["model"])
        listing = known[item["owner"]].get(identity)
        previous_owner = item.get("previousOwner")
        previous = known.get(previous_owner, {}).get(identity)
        if not listing:
            photo = upload_file(api, HERE / "images" / (item["image"] + ".webp"), item["image"])
            gallery_ids = upload_gallery(api, item)
            listing = api.request("POST", root, {
                "equipmentTypeId": type_id, "brandId": brand_id,
                "name": item["name"], "model": item["model"],
                "description": item["description"],
                "manufactureYear": item.get("year"), "schemaVersion": version,
                "specValues": spec_values,
                "mediaIds": [photo, *gallery_ids], "thumbnailMediaId": photo,
                "rentalRate": {"dailyRate": item["daily"], "weeklyRate": item["weekly"],
                               "monthlyRate": item["monthly"], "currency": "VND"},
                "depositAmount": item["deposit"], "createInitialUnit": False,
            })

        listing_path = f"{root}/{listing['id']}"
        changes = {}
        if listing.get("description") != item["description"]:
            changes["description"] = item["description"]
        if listing.get("specValues") != spec_values:
            changes.update({"specValues": spec_values, "schemaVersion": version})
        if changes:
            api.request("PATCH", listing_path, changes)
        attach_gallery(api, listing_path, listing, item)
        assets = api.request("GET", f"{listing_path}/assets?pageSize=50")["items"]
        existing = {asset["serialNumber"] for asset in assets}
        serial_key = item.get("serialKey", item["image"]).upper()
        expected = [f"IR-DEMO-{serial_key}-{index:02}" for index in range(1, item["units"] + 1)]
        missing = [{"serialNumber": serial} for serial in expected if serial not in existing]
        if missing:
            api.request("POST", f"{listing_path}/assets/batch", {"assets": missing})
        status = str(listing["status"]).lower()
        activated = status in {"1", "draft"} or (previous_owner is not None and status in {"3", "inactive"})
        if activated:
            api.request("PATCH", listing_path, {"status": "Active"})
        if item.get("soldOut"):
            assets = api.request("GET", f"{listing_path}/assets?pageSize=50")["items"]
            if {asset["serialNumber"] for asset in assets} != set(expected):
                raise RuntimeError(f"Unexpected assets on the demo lot for {item['name']}.")
            for asset in assets:
                if asset["acceptingBookings"]:
                    api.request("PATCH", f"{INVENTORY}/assets/{asset['id']}/accepting-bookings", {
                        "acceptingBookings": False,
                        "reason": "Kho tạm ngừng nhận lịch thuê cho lô thiết bị này.",
                    })
        public = api.request("GET", f"{INVENTORY}/public/equipment-listings/{listing['id']}")
        if public["id"] != listing["id"]:
            raise RuntimeError(f"Public listing not confirmed for {item['name']}.")
        if item.get("soldOut"):
            if public["availableQuantity"] != 0:
                raise RuntimeError(f"Expected zero units available for {item['name']}.")
            if not 5 <= len(public["media"]) <= 10:
                raise RuntimeError(f"Expected 5–10 public images for {item['name']}.")
        if previous and str(previous["status"]).lower() in {"2", "active"}:
            try:
                sessions[previous_owner].request("PATCH", f"{root}/{previous['id']}", {"status": "Inactive"})
            except ApiError:
                if activated:
                    api.request("PATCH", listing_path, {"status": "Inactive"})
                raise
        references[listing["id"]] = {"source": item["reference"], "reviews": item["reviewScenarios"]}
        print(f"Listing ready: {item['name']} ({public['availableQuantity']} rentable units) | {listing['id']}")
    return references


def seed_sold_out_lots(base_url, credentials, products):
    templates = [item for item in products if item["image"] in SOLD_OUT_MODELS]
    if {item["image"] for item in templates} != SOLD_OUT_MODELS:
        raise SystemExit("Missing templates for the sold-out lots.")
    sessions = {}
    for role in dict.fromkeys(item["owner"] for item in templates):
        api = Api(base_url)
        api.login(credentials[role]["email"], credentials[role]["password"])
        org = api.request("GET", f"{AUTH}/organizations/mine")
        if not org or org["slug"] != f"indurental-demo-{role}":
            raise SystemExit(f"Could not verify the demo organization for {role}.")
        sessions[role] = api
    known = owner_listings(sessions, sessions)
    catalog = {}
    lots = []
    for item in templates:
        template = known[item["owner"]].get((item["name"], item["model"]))
        if not template:
            raise SystemExit(f"Listing must exist before duplicating its equipment configuration: {item['name']}")
        catalog[item["image"]] = (template["brandId"], template["equipmentTypeId"], template["schemaVersion"])
        lots.append({
            **item,
            "name": f"{item['name']} – Lô B",
            "units": 1,
            "serialKey": f"{item['image']}-LOT-B",
            "soldOut": True,
            "previousOwner": None,
        })
    seed_listings(sessions, lots, catalog)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", required=True, help="API origin, e.g. https://api.example.net")
    parser.add_argument("--credentials", type=Path, required=True, help="Private 0600 account file, created if absent")
    parser.add_argument("--bootstrap-key-stdin", action="store_true",
                        help="Read the administrator creation key from stdin on first run")
    parser.add_argument("--supplier-contacts", type=Path, help="Approved public contact details keyed by site or tools")
    parser.add_argument("--references", type=Path, help="Export the public reference notes for seeded listings")
    parser.add_argument("--only-ready-images", action="store_true", help="Import products with available image files")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--galleries-only", action="store_true", help="Attach the four gallery views to existing listings")
    mode.add_argument("--sold-out-only", action="store_true", help="Add ten public demo lots with zero rentable units")
    args = parser.parse_args()
    url = urlsplit(args.base_url)
    local = url.hostname in {"localhost", "127.0.0.1", "::1"}
    if not url.hostname or url.path.rstrip("/") or url.username or url.query or url.fragment or (
        url.scheme != "https" and not (local and url.scheme == "http")
    ):
        parser.error("Provide an HTTPS API origin or an HTTP loopback origin.")
    base_url = args.base_url.rstrip("/")
    products = json.loads((HERE / "industrial-equipment.json").read_text())
    ready = [
        item for item in products
        if (HERE / "images" / (item["image"] + ".webp")).is_file()
        and (not args.galleries_only or all(path.is_file() for path in gallery_paths(item)))
    ]
    if len(ready) != len(products) and not args.only_ready_images:
        missing = sorted({item["image"] for item in products} - {item["image"] for item in ready})
        raise SystemExit(f"Missing equipment images: {', '.join(missing)}")
    products = ready

    if not args.credentials.exists() and not args.bootstrap_key_stdin:
        parser.error("A new credential file requires --bootstrap-key-stdin.")
    creation_key = sys.stdin.readline().strip() if args.bootstrap_key_stdin else None
    if args.bootstrap_key_stdin and not creation_key:
        parser.error("The administrator creation key was empty.")
    creds = read_credentials(args.credentials, base_url)
    if args.sold_out_only:
        seed_sold_out_lots(base_url, creds, products)
        return
    sessions = seed_accounts(base_url, creds, creation_key)
    if args.galleries_only:
        seed_galleries(sessions, products)
        return
    contacts = json.loads(args.supplier_contacts.read_text()) if args.supplier_contacts else {}
    for index, role in enumerate(WAREHOUSES, 1):
        seed_supplier(sessions["admin"], sessions[role], role, creds[role], index, contacts.get(role, {}))
    catalog = seed_catalog(sessions["admin"], products)
    references = seed_listings(sessions, products, catalog)
    if args.references:
        args.references.write_text(json.dumps(references, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    try:
        main()
    except ApiError as error:
        request, _, payload = str(error).partition("\n")
        try:
            problem = json.loads(payload)
            code = problem.get("code") or ",".join(problem.get("errors", {})) or problem.get("title")
        except (ValueError, AttributeError):
            code = None
        print(f"Seed stopped: {request}" + (f" ({code})" if code else ""), file=sys.stderr)
        raise SystemExit(1) from None
