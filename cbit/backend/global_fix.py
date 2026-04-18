import os

def fix_unicode_arrows(directory):
    for root, dirs, files in os.walk(directory):
        for file in files:
            if file.endswith(".py"):
                path = os.path.join(root, file)
                try:
                    with open(path, "r", encoding="utf-8") as f:
                        content = f.read()
                    
                    if "->" in content:
                        print(f"Fixing {path}...")
                        new_content = content.replace("->", "->")
                        with open(path, "w", encoding="utf-8") as f:
                            f.write(new_content)
                except Exception as e:
                    print(f"Could not process {path}: {e}")

if __name__ == "__main__":
    fix_unicode_arrows(".")
