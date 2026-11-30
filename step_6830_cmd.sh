python3 -c "
with open('/tmp/generate_doc_pdf.py', 'r') as f:
    code = f.read()

code = code.replace(\"img_b64('21_project_workspace_invoices_tab.png')\", \"img_b64('21_project_workspace_invoices_tab.jpg')\")
code = code.replace(\"'--disable-gpu',\", \"'--disable-gpu',\n    '--no-pdf-header-footer',\")

with open('/tmp/generate_doc_pdf.py', 'w') as f:
    f.write(code)

print('Updated /tmp/generate_doc_pdf.py with correct jpg extension and --no-pdf-header-footer flag.')
" && python3 /tmp/generate_doc_pdf.py