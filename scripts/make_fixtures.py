"""Genera PDFs de prueba para el auditor."""
import datetime, io, sys, os
from pathlib import Path
from cryptography import x509
from cryptography.x509.oid import NameOID, ExtendedKeyUsageOID
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4, letter
from PIL import Image
from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject, TextStringObject, DictionaryObject, ArrayObject, FloatObject, NumberObject
from pypdf.annotations import FreeText, Text

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
WORK = Path(sys.argv[2])
WORK.mkdir(parents=True, exist_ok=True)
now = datetime.datetime.now(datetime.timezone.utc)

def key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)

def name(cn, o='Auditoría de Pruebas', c='CO'):
    return x509.Name([x509.NameAttribute(NameOID.COUNTRY_NAME, c), x509.NameAttribute(NameOID.ORGANIZATION_NAME, o), x509.NameAttribute(NameOID.COMMON_NAME, cn)])

def cert(subject_key, subject, issuer_key, issuer, ca=False, eku=None):
    b = (x509.CertificateBuilder().subject_name(subject).issuer_name(issuer)
         .public_key(subject_key.public_key()).serial_number(x509.random_serial_number())
         .not_valid_before(now - datetime.timedelta(days=30)).not_valid_after(now + datetime.timedelta(days=365))
         .add_extension(x509.BasicConstraints(ca=ca, path_length=None), critical=True)
         .add_extension(x509.KeyUsage(digital_signature=not ca, content_commitment=not ca, key_encipherment=False, data_encipherment=False,
                                      key_agreement=False, key_cert_sign=ca, crl_sign=ca, encipher_only=False, decipher_only=False), critical=True)
         .add_extension(x509.SubjectKeyIdentifier.from_public_key(subject_key.public_key()), critical=False))
    if eku:
        b = b.add_extension(x509.ExtendedKeyUsage(eku), critical=eku == [ExtendedKeyUsageOID.TIME_STAMPING])
    if not ca:
        b = b.add_extension(x509.CRLDistributionPoints([x509.DistributionPoint([x509.UniformResourceIdentifier('http://crl.example.test/ca.crl')], None, None, None)]), critical=False)
    return b.sign(issuer_key, hashes.SHA256())

def save(name_, obj):
    p = WORK / name_
    if isinstance(obj, x509.Certificate):
        p.write_bytes(obj.public_bytes(serialization.Encoding.PEM))
    else:
        p.write_bytes(obj.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    return str(p)

ca_key = key(); ca_name = name('CA Raíz de Pruebas')
ca = cert(ca_key, ca_name, ca_key, ca_name, ca=True)
signer_key = key(); signer = cert(signer_key, name('Ana Pérez'), ca_key, ca_name, eku=[ExtendedKeyUsageOID.EMAIL_PROTECTION])
signer2_key = key(); signer2 = cert(signer2_key, name('Carlos Gómez'), ca_key, ca_name)
tsa_key = key(); tsa = cert(tsa_key, name('TSA de Pruebas'), ca_key, ca_name, eku=[ExtendedKeyUsageOID.TIME_STAMPING])
paths = {n: save(f'{n}.pem', o) for n, o in [('ca', ca), ('ca_key', ca_key), ('signer', signer), ('signer_key', signer_key), ('signer2', signer2), ('signer2_key', signer2_key), ('tsa', tsa), ('tsa_key', tsa_key)]}

# ---------- Documento base ----------
img = Image.new('RGB', (120, 80))
for x in range(120):
    for y in range(80):
        img.putpixel((x, y), (x * 2, y * 3, 150))
img_path = WORK / 'img.jpg'; img.save(img_path, 'JPEG')

buf = io.BytesIO()
c = canvas.Canvas(buf, pagesize=A4)
c.setTitle('Contrato de servicios de prueba'); c.setAuthor('Equipo de Auditoría'); c.setSubject('Documento de prueba'); c.setKeywords('auditoría, pdf, prueba'); c.setCreator('Generador de fixtures')
c.bookmarkPage('p1'); c.addOutlineEntry('1. Introducción', 'p1', level=0)
c.setFont('Helvetica-Bold', 18); c.drawString(72, 770, 'Contrato de servicios de prueba')
c.setFont('Helvetica', 11)
for i, line in enumerate(['Este documento sirve para probar el auditor de PDF.', 'Contiene texto, imágenes, enlaces, formularios y anotaciones.', 'Visite https://example.org para más información.']):
    c.drawString(72, 740 - i * 16, line)
c.linkURL('https://example.org', (72, 700, 300, 716), relative=0)
c.drawImage(str(img_path), 72, 560, width=180, height=120)
c.acroForm.textfield(name='nombre', tooltip='Nombre completo', x=72, y=480, width=250, height=20, value='Ana Pérez')
c.acroForm.checkbox(name='acepta', tooltip='Acepta términos', x=72, y=450, checked=True)
c.showPage()
c.bookmarkPage('p2'); c.addOutlineEntry('2. Condiciones', 'p2', level=0); c.addOutlineEntry('2.1 Plazos', 'p2', level=1); c.addOutlineEntry('2.2 Pagos', 'p2', level=1)
c.setFont('Times-Roman', 12); c.drawString(72, 770, 'Condiciones generales del servicio.')
c.showPage()
c.bookmarkPage('p3'); c.addOutlineEntry('3. Anexo escaneado', 'p3', level=0)
c.drawImage(str(img_path), 50, 100, width=495, height=650)
c.showPage()
c.save()

w = PdfWriter(clone_from=PdfReader(io.BytesIO(buf.getvalue())))
w.add_annotation(page_number=0, annotation=Text(text='Revisar la cláusula 3 antes de firmar.', rect=(400, 760, 420, 780)))
note = FreeText(text='Aprobado por el área legal', rect=(300, 400, 520, 440))
w.add_annotation(page_number=1, annotation=note)
w.add_attachment('datos.csv', b'id,valor\n1,100\n2,200\n')
from pypdf.actions import JavaScript
w.add_open_action(JavaScript("app.alert('Documento de prueba');"))
w.add_metadata({'/Producer': 'Fixture Producer 1.0', '/Departamento': 'Legal'})
base = OUT / '01-completo.pdf'
with open(base, 'wb') as f: w.write(f)

# ---------- Cifrado ----------
w = PdfWriter(clone_from=PdfReader(base))
w.encrypt(user_password='1234', owner_password='propietario', algorithm='AES-256', permissions_flag=-3904 & ~0b100)
with open(OUT / '02-cifrado-clave-1234.pdf', 'wb') as f: w.write(f)
w = PdfWriter(clone_from=PdfReader(base))
w.encrypt(user_password='', owner_password='propietario', algorithm='RC4-128', permissions_flag=-3904 & ~0b10000)
with open(OUT / '03-cifrado-rc4-sin-clave.pdf', 'wb') as f: w.write(f)

# ---------- Firmado (sin JS para simplificar) ----------
buf2 = io.BytesIO()
w = PdfWriter(clone_from=PdfReader(io.BytesIO(buf.getvalue())))
w.add_metadata({'/Producer': 'Fixture Producer 1.0'})
w.write(buf2)
unsigned = OUT / '_base-sin-firma.pdf'; unsigned.write_bytes(buf2.getvalue())
print('base ok')

# ---------- Firmas con pyHanko ----------
from pyhanko.sign import signers, fields
from pyhanko.sign.fields import MDPPerm
from pyhanko.sign.timestamps.dummy_client import DummyTimeStamper
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.keys import load_cert_from_pemder, load_private_key_from_pemder
from pyhanko_certvalidator.registry import SimpleCertificateStore

ca_a = load_cert_from_pemder(paths['ca'])
def mk_signer(c, k):
    return signers.SimpleSigner(signing_cert=load_cert_from_pemder(paths[c]), signing_key=load_private_key_from_pemder(paths[k], None),
                                cert_registry=SimpleCertificateStore.from_certs([ca_a]))
ts = DummyTimeStamper(tsa_cert=load_cert_from_pemder(paths['tsa']), tsa_key=load_private_key_from_pemder(paths['tsa_key'], None),
                      certs_to_embed=SimpleCertificateStore.from_certs([ca_a]))

def sign(src, dst, field, signer_, box, reason, timestamper=None, certify=False):
    with open(src, 'rb') as inf:
        w = IncrementalPdfFileWriter(inf)
        meta = signers.PdfSignatureMetadata(field_name=field, reason=reason, location='Bogotá, Colombia', md_algorithm='sha256',
                                            certify=certify, docmdp_permissions=MDPPerm.FILL_FORMS if certify else MDPPerm.FILL_FORMS,
                                            subfilter=fields.SigSeedSubFilter.PADES)
        ps = signers.PdfSigner(meta, signer=signer_, timestamper=timestamper,
                               new_field_spec=fields.SigFieldSpec(field, box=box, on_page=0) if box else fields.SigFieldSpec(field))
        with open(dst, 'wb') as out:
            ps.sign_pdf(w, output=out)

s1 = OUT / '04-firmado-con-sello.pdf'
sign(unsigned, s1, 'FirmaAna', mk_signer('signer', 'signer_key'), (360, 60, 540, 120), 'Aprobación del contrato', ts)

# Modificación incremental posterior a la firma
w = PdfWriter(str(s1), incremental=True)
w.add_annotation(page_number=1, annotation=Text(text='Comentario añadido después de firmar', rect=(100, 100, 120, 120)))
s2 = OUT / '05-firmado-y-modificado.pdf'
with open(s2, 'wb') as f: w.write(f)

# Segunda firma (sin sello de tiempo, invisible) sobre la versión modificada
s3 = OUT / '06-dos-firmas.pdf'
sign(s2, s3, 'FirmaCarlos', mk_signer('signer2', 'signer2_key'), None, 'Visto bueno')

# Firma de certificación (DocMDP)
s4 = OUT / '07-certificado-docmdp.pdf'
sign(unsigned, s4, 'Certificacion', mk_signer('signer', 'signer_key'), (360, 60, 540, 120), 'Certificación', ts, certify=True)

# Documento manipulado: se altera un byte dentro del rango firmado
data = bytearray(s1.read_bytes())
idx = data.find(b'Contrato de servicios de prueba')
if idx == -1:
    idx = data.find(b'Fixture Producer')
data[idx] = ord('X') if data[idx] != ord('X') else ord('Y')
(OUT / '08-firmado-manipulado.pdf').write_bytes(bytes(data))
print('signed ok')
