import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template

app = Flask(__name__)

ATOM_NAMESPACE = {'atom': 'http://www.w3.org/2005/Atom'}

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    try:
        # Request feed with headers to avoid user-agent blocking
        req = urllib.request.Request(
            url, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        
        entries = []
        for entry in root.findall('atom:entry', ATOM_NAMESPACE):
            title_el = entry.find('atom:title', ATOM_NAMESPACE)
            id_el = entry.find('atom:id', ATOM_NAMESPACE)
            updated_el = entry.find('atom:updated', ATOM_NAMESPACE)
            
            # Extract link href
            link_el = entry.find("atom:link[@rel='alternate']", ATOM_NAMESPACE)
            if link_el is None:
                link_el = entry.find("atom:link", ATOM_NAMESPACE)
            link_href = link_el.attrib.get('href', '') if link_el is not None else ''
            
            content_el = entry.find('atom:content', ATOM_NAMESPACE)
            
            entries.append({
                'title': title_el.text if title_el is not None else '',
                'id': id_el.text if id_el is not None else '',
                'updated': updated_el.text if updated_el is not None else '',
                'link': link_href,
                'content': content_el.text if content_el is not None else ''
            })
            
        return jsonify({
            'success': True,
            'entries': entries
        })
        
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)
