#include "index.h"
#include <iostream>
#include <string>
#include <vector>

// Minimal JSON helpers (no external lib)
std::string escape_json(const std::string& s) {
    std::string out;
    for (char c : s) {
        if (c == '"')  out += "\\\"";
        else if (c == '\\') out += "\\\\";
        else if (c == '\n') out += "\\n";
        else if (c == '\r') out += "\\r";
        else out += c;
    }
    return out;
}

std::string result_to_json(const InvertedIndex::SearchResult& r) {
    return "{\"doc_id\":" + std::to_string(r.doc_id) +
           ",\"score\":" + std::to_string(r.score) +
           ",\"title\":\"" + escape_json(r.title) + "\"" +
           ",\"url\":\"" + escape_json(r.url) + "\"" +
           ",\"snippet\":\"" + escape_json(r.snippet) + "\"}";
}

int main() {
    InvertedIndex idx;

    std::string line;
    while (std::getline(std::cin, line)) {
        if (line.empty()) continue;

        // Commands over stdin:
        // ADD|id|url|title|content
        // SEARCH|query
        // STATS
        // BOOL_AND|term1,term2,...
        // BOOL_OR|term1,term2,...
        // BOOL_NOT|term

        size_t sep = line.find('|');
        if (sep == std::string::npos) { std::cout << "{\"error\":\"bad command\"}\n"; continue; }

        std::string cmd = line.substr(0, sep);
        std::string rest = line.substr(sep + 1);

        if (cmd == "ADD") {
            // ADD|id|url|title|content
            auto p1 = rest.find('|');
            auto p2 = rest.find('|', p1 + 1);
            auto p3 = rest.find('|', p2 + 1);
            if (p1 == std::string::npos || p2 == std::string::npos || p3 == std::string::npos) {
                std::cout << "{\"error\":\"bad ADD format\"}\n";
            } else {
                Document doc;
                doc.id      = std::stoi(rest.substr(0, p1));
                doc.url     = rest.substr(p1 + 1, p2 - p1 - 1);
                doc.title   = rest.substr(p2 + 1, p3 - p2 - 1);
                doc.content = rest.substr(p3 + 1);
                idx.add_document(doc);
                std::cout << "{\"status\":\"added\",\"doc_id\":" << doc.id << "}\n";
            }
        }
        else if (cmd == "SEARCH") {
            auto results = idx.search(rest, 10);
            std::cout << "{\"query\":\"" << escape_json(rest) << "\",\"results\":[";
            for (size_t i = 0; i < results.size(); ++i) {
                if (i) std::cout << ",";
                std::cout << result_to_json(results[i]);
            }
            std::cout << "]}\n";
        }
        else if (cmd == "STATS") {
            std::cout << "{\"total_docs\":" << idx.doc_count()
                      << ",\"unique_terms\":" << idx.term_count() << "}\n";
        }
        else if (cmd == "BOOL_AND") {
            std::vector<std::string> terms;
            std::istringstream iss(rest);
            std::string t;
            while (std::getline(iss, t, ',')) terms.push_back(idx.normalize(t));
            auto ids = idx.and_query(terms);
            std::cout << "{\"type\":\"AND\",\"doc_ids\":[";
            for (size_t i = 0; i < ids.size(); ++i) { if (i) std::cout << ","; std::cout << ids[i]; }
            std::cout << "]}\n";
        }
        else if (cmd == "BOOL_OR") {
            std::vector<std::string> terms;
            std::istringstream iss(rest);
            std::string t;
            while (std::getline(iss, t, ',')) terms.push_back(idx.normalize(t));
            auto ids = idx.or_query(terms);
            std::cout << "{\"type\":\"OR\",\"doc_ids\":[";
            for (size_t i = 0; i < ids.size(); ++i) { if (i) std::cout << ","; std::cout << ids[i]; }
            std::cout << "]}\n";
        }
        else if (cmd == "BOOL_NOT") {
            auto ids = idx.not_query(idx.normalize(rest));
            std::cout << "{\"type\":\"NOT\",\"doc_ids\":[";
            for (size_t i = 0; i < ids.size(); ++i) { if (i) std::cout << ","; std::cout << ids[i]; }
            std::cout << "]}\n";
        }
        else {
            std::cout << "{\"error\":\"unknown command\"}\n";
        }
        std::cout.flush();
    }
    return 0;
}
