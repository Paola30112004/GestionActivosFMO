import re
import os
import subprocess

md_path = r"C:\Users\Dell\.gemini\antigravity-ide\brain\72036855-1049-4be1-a2e6-d35285391565\documento_tecnico_diccionario_datos.md"
html_path = r"c:\Users\Dell\OneDrive\Desktop\Proyecto_Final\documento_tecnico_diccionario_datos.html"
pdf_path = r"c:\Users\Dell\OneDrive\Desktop\Proyecto_Final\documento_tecnico_diccionario_datos.pdf"

with open(md_path, "r", encoding="utf-8") as f:
    text = f.read()

# Replace header structure
text = text.replace("# Documento Técnico y Diccionario de Datos\n## Sistema Web de Gestión de Activos TI — CVG Ferrominera Orinoco",
                    '<div class="header-banner"><h1>Documento Técnico y Diccionario de Datos</h1><div class="subtitle">Sistema Web de Gestión de Activos TI — CVG Ferrominera Orinoco</div><div class="meta-info"><strong>Área:</strong> Gerencia de Informática / Pasantías de Ingeniería &nbsp;|&nbsp; <strong>Motor:</strong> PostgreSQL (Supabase)</div></div>')

# Split sections / lines
lines = text.split("\n")
html_lines = []
in_table = False
table_has_header = False

for line in lines:
    stripped = line.strip()
    
    # Process table
    if stripped.startswith("|") and stripped.endswith("|"):
        # Check if separator row
        if re.match(r"^\|(\s*:?-+:?\s*\|)+$", stripped):
            continue
        
        cells = [c.strip() for c in stripped[1:-1].split("|")]
        if not in_table:
            in_table = True
            table_has_header = False
            html_lines.append('<div class="table-wrapper"><table>')
            html_lines.append('<thead><tr>' + ''.join(f'<th>{c}</th>' for c in cells) + '</tr></thead><tbody>')
        else:
            html_lines.append('<tr>' + ''.join(f'<td>{c}</td>' for c in cells) + '</tr>')
        continue
    else:
        if in_table:
            html_lines.append('</tbody></table></div>')
            in_table = False

    # Blockquotes
    if stripped.startswith("> "):
        content = stripped[2:]
        if content.startswith("[!IMPORTANT]"):
            html_lines.append(f'<div class="callout callout-important"><strong>IMPORTANTE:</strong>')
        else:
            html_lines.append(f'<blockquote>{content}</blockquote>')
        continue

    # Headings
    if stripped.startswith("### "):
        html_lines.append(f'<h3>{stripped[4:]}</h3>')
    elif stripped.startswith("## "):
        html_lines.append(f'<h2>{stripped[3:]}</h2>')
    elif stripped.startswith("# "):
        html_lines.append(f'<h1>{stripped[2:]}</h1>')
    elif stripped == "---":
        html_lines.append('<hr/>')
    elif stripped.startswith("- "):
        html_lines.append(f'<li>{stripped[2:]}</li>')
    elif re.match(r"^\d+\.\s+", stripped):
        html_lines.append(f'<li>{re.sub(r"^\d+\.\s+", "", stripped)}</li>')
    elif stripped:
        if stripped.startswith("*Documento generado"):
            html_lines.append(f'<div class="footer-note">{stripped}</div>')
        else:
            html_lines.append(f'<p>{stripped}</p>')
    else:
        html_lines.append('')

if in_table:
    html_lines.append('</tbody></table></div>')

body_content = "\n".join(html_lines)

# Wrap consecutive <li> into <ul>
body_content = re.sub(r'(<li>.*?</li>(?:\s*<li>.*?</li>)*)', r'<ul>\1</ul>', body_content, flags=re.DOTALL)

# Format markdown bold, italic, code
body_content = re.sub(r'\*\*(.*?)\*\*', r'<strong>\1</strong>', body_content)
body_content = re.sub(r'\*(.*?)\*', r'<em>\1</em>', body_content)
body_content = re.sub(r'`(.*?)`', r'<code>\1</code>', body_content)

html_document = f'''<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Documento Técnico y Diccionario de Datos - CVG Ferrominera Orinoco</title>
<style>
  @page {{
    size: letter;
    margin: 18mm 15mm 20mm 15mm;
    @bottom-right {{
      content: "Página " counter(page);
      font-size: 8pt;
      color: #64748b;
    }}
  }}
  * {{
    box-sizing: border-box;
  }}
  body {{
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #1e293b;
    line-height: 1.55;
    font-size: 10pt;
    margin: 0;
    padding: 0;
  }}
  .header-banner {{
    background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%);
    color: white;
    padding: 24px 28px;
    border-radius: 8px;
    margin-bottom: 24px;
    box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);
  }}
  .header-banner h1 {{
    font-size: 19pt;
    margin: 0 0 8px 0;
    font-weight: 700;
    letter-spacing: -0.5px;
    color: #ffffff;
    border: none;
    padding: 0;
  }}
  .header-banner .subtitle {{
    font-size: 12pt;
    color: #93c5fd;
    font-weight: 500;
    margin-bottom: 12px;
  }}
  .header-banner .meta-info {{
    font-size: 8.5pt;
    color: #cbd5e1;
    border-top: 1px solid rgba(255,255,255,0.2);
    padding-top: 8px;
  }}
  h2 {{
    color: #1e3a8a;
    font-size: 13.5pt;
    border-bottom: 2px solid #e2e8f0;
    padding-bottom: 4px;
    margin-top: 24px;
    margin-bottom: 12px;
    page-break-after: avoid;
    font-weight: 700;
  }}
  h3 {{
    color: #0f172a;
    font-size: 11pt;
    margin-top: 16px;
    margin-bottom: 8px;
    page-break-after: avoid;
    font-weight: 600;
  }}
  p {{
    margin: 0 0 10px 0;
    text-align: justify;
  }}
  ul {{
    margin: 0 0 12px 0;
    padding-left: 20px;
  }}
  li {{
    margin-bottom: 5px;
    text-align: justify;
  }}
  blockquote {{
    margin: 10px 0 12px 0;
    padding: 10px 14px;
    background-color: #f8fafc;
    border-left: 4px solid #3b82f6;
    color: #334155;
    font-size: 9.5pt;
    border-radius: 0 4px 4px 0;
  }}
  .table-wrapper {{
    width: 100%;
    margin: 12px 0 16px 0;
    page-break-inside: avoid;
  }}
  table {{
    width: 100%;
    border-collapse: collapse;
    font-size: 8.5pt;
  }}
  th, td {{
    border: 1px solid #cbd5e1;
    padding: 6px 8px;
    text-align: left;
    vertical-align: top;
  }}
  th {{
    background-color: #1e3a8a;
    color: #ffffff;
    font-weight: 600;
    letter-spacing: 0.2px;
  }}
  tr:nth-child(even) {{
    background-color: #f8fafc;
  }}
  code {{
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
    background-color: #f1f5f9;
    color: #b91c1c;
    padding: 1.5px 4px;
    border-radius: 3px;
    font-size: 8.2pt;
    border: 1px solid #e2e8f0;
  }}
  hr {{
    border: none;
    border-top: 1px solid #e2e8f0;
    margin: 20px 0;
  }}
  .callout {{
    padding: 10px 14px;
    margin: 12px 0;
    border-radius: 4px;
    font-size: 9.5pt;
  }}
  .callout-important {{
    background-color: #eff6ff;
    border-left: 4px solid #2563eb;
    color: #1e40af;
  }}
  .footer-note {{
    margin-top: 30px;
    padding-top: 12px;
    border-top: 1px solid #cbd5e1;
    text-align: center;
    font-size: 8.5pt;
    color: #64748b;
    font-style: italic;
  }}
</style>
</head>
<body>
{body_content}
</body>
</html>
'''

with open(html_path, "w", encoding="utf-8") as f:
    f.write(html_document)

print(f"HTML generado exitosamente en: {html_path}")

# Run headless Edge/Chrome to generate PDF
edge_cmd = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "--headless",
    "--disable-gpu",
    "--no-pdf-header-footer",
    f"--print-to-pdf={pdf_path}",
    html_path
]

res = subprocess.run(edge_cmd, capture_output=True, text=True)
if os.path.exists(pdf_path) and os.path.getsize(pdf_path) > 0:
    print(f"PDF generado con éxito: {pdf_path} ({os.path.getsize(pdf_path)} bytes)")
else:
    print(f"Error o salida: {res.stderr} {res.stdout}")
