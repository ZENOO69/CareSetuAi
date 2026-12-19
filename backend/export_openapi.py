import json
from pathlib import Path
from app.main import app


def main() -> None:
    out_path = Path(__file__).resolve().parent / "openapi.json"
    schema = app.openapi()
    out_path.write_text(json.dumps(schema, indent=2), encoding="utf-8")
    print(f"Exported OpenAPI schema to {out_path}")


if __name__ == "__main__":
    main()
