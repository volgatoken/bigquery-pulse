import re
import requests
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# Simple in-memory cache to avoid rate-limiting
_cache = {
    "data": None,
    "timestamp": 0
}

def clean_html_tags(text):
    """Utility to strip basic HTML tags for previews if needed."""
    if not text:
        return ""
    clean = re.sub(r'<[^>]*>', '', text)
    return re.sub(r'\s+', ' ', clean).strip()

def parse_release_notes():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    try:
        # Fetch with a timeout
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
        response = requests.get(url, headers=headers, timeout=15)
        response.raise_for_status()
        
        # Parse Atom Feed XML
        root = ET.fromstring(response.content)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = root.findall('atom:entry', ns)
        parsed_items = []
        
        for entry in entries:
            title_elem = entry.find('atom:title', ns)
            date_str = title_elem.text if title_elem is not None else "Unknown Date"
            
            updated_elem = entry.find('atom:updated', ns)
            updated_str = updated_elem.text if updated_elem is not None else ""
            
            link_elem = entry.find('atom:link[@rel="alternate"]', ns)
            link = link_elem.attrib.get('href') if link_elem is not None else ""
            
            content_elem = entry.find('atom:content', ns)
            content_html = content_elem.text if content_elem is not None else ""
            
            if not content_html:
                continue
            
            # Split the content by h3 tags to isolate individual updates in a single day
            parts = re.split(r'(<h3>.*?</h3>)', content_html)
            
            if len(parts) <= 1:
                # No h3 tags, treat the whole content as one item
                parsed_items.append({
                    "id": f"{date_str.replace(' ', '_').lower()}_0",
                    "date": date_str,
                    "updated": updated_str,
                    "link": link,
                    "category": "Update",
                    "description": content_html.strip(),
                    "plain_text": clean_html_tags(content_html)
                })
            else:
                # Handle text before the first h3, if any exists
                first_text = parts[0].strip()
                if first_text:
                    parsed_items.append({
                        "id": f"{date_str.replace(' ', '_').lower()}_pre",
                        "date": date_str,
                        "updated": updated_str,
                        "link": link,
                        "category": "Update",
                        "description": first_text,
                        "plain_text": clean_html_tags(first_text)
                    })
                
                item_idx = 0
                for i in range(1, len(parts), 2):
                    h3_tag = parts[i]
                    desc_html = parts[i+1] if i+1 < len(parts) else ""
                    
                    # Extract category name from <h3>Category</h3>
                    category = re.sub(r'<[^>]*>', '', h3_tag).strip()
                    desc_html = desc_html.strip()
                    
                    item_id = f"{date_str.replace(' ', '_').lower()}_{item_idx}"
                    item_idx += 1
                    
                    parsed_items.append({
                        "id": item_id,
                        "date": date_str,
                        "updated": updated_str,
                        "link": link,
                        "category": category,
                        "description": desc_html,
                        "plain_text": clean_html_tags(desc_html)
                    })
                    
        return parsed_items, None
    except Exception as e:
        return [], str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    import time
    
    # Check cache (cache for 120 seconds unless forced)
    current_time = time.time()
    if not force_refresh and _cache["data"] is not None and (current_time - _cache["timestamp"] < 120):
        return jsonify({
            "success": True,
            "source": "cache",
            "releases": _cache["data"]
        })
        
    releases, error = parse_release_notes()
    
    if error:
        # If there's an error but we have cached data, fallback to cache
        if _cache["data"] is not None:
            return jsonify({
                "success": True,
                "source": "cache_fallback",
                "error_details": error,
                "releases": _cache["data"]
            })
        return jsonify({
            "success": False,
            "error": "Failed to fetch release notes feed.",
            "details": error
        }), 500
        
    # Update cache
    _cache["data"] = releases
    _cache["timestamp"] = current_time
    
    return jsonify({
        "success": True,
        "source": "network",
        "releases": releases
    })

if __name__ == '__main__':
    app.run(debug=True, port=5001)
