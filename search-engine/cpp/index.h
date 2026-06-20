#pragma once
#include <string>
#include <vector>
#include <unordered_map>
#include <unordered_set>
#include <map>
#include <cmath>
#include <algorithm>
#include <sstream>
#include <fstream>
#include <iostream>

struct Document {
    int id;
    std::string url;
    std::string title;
    std::string content;
};

struct Posting {
    int doc_id;
    int term_freq;
};

class InvertedIndex {
public:
    // posting list: term -> list of (doc_id, term_freq)
    std::unordered_map<std::string, std::vector<Posting>> index;
    std::unordered_map<int, Document> docs;
    std::unordered_map<int, int> doc_length; // total terms per doc
    int total_docs = 0;

    std::string normalize(const std::string& token) {
        std::string out;
        for (char c : token) {
            if (std::isalpha(c)) out += std::tolower(c);
        }
        return out;
    }

    std::vector<std::string> tokenize(const std::string& text) {
        std::vector<std::string> tokens;
        std::istringstream iss(text);
        std::string word;
        while (iss >> word) {
            std::string norm = normalize(word);
            if (!norm.empty()) tokens.push_back(norm);
        }
        return tokens;
    }

    void add_document(const Document& doc) {
        docs[doc.id] = doc;
        total_docs++;

        auto tokens = tokenize(doc.title + " " + doc.content);
        doc_length[doc.id] = tokens.size();

        // count term frequencies
        std::unordered_map<std::string, int> freq;
        for (const auto& t : tokens) freq[t]++;

        for (const auto& [term, tf] : freq) {
            index[term].push_back({doc.id, tf});
        }
    }

    // TF-IDF score for a term in a document
    double tfidf(const std::string& term, int doc_id) {
        auto it = index.find(term);
        if (it == index.end()) return 0.0;

        int tf = 0;
        for (const auto& p : it->second) {
            if (p.doc_id == doc_id) { tf = p.term_freq; break; }
        }
        if (tf == 0) return 0.0;

        int df = it->second.size();
        double idf = std::log((double)total_docs / (df + 1)) + 1.0;
        double tf_norm = (double)tf / doc_length[doc_id];
        return tf_norm * idf;
    }

    // AND query — returns doc_ids present in ALL posting lists
    std::vector<int> and_query(const std::vector<std::string>& terms) {
        if (terms.empty()) return {};
        std::unordered_set<int> result;
        bool first = true;
        for (const auto& term : terms) {
            auto it = index.find(term);
            if (it == index.end()) return {}; // AND: any miss = empty
            std::unordered_set<int> cur;
            for (const auto& p : it->second) cur.insert(p.doc_id);
            if (first) { result = cur; first = false; }
            else {
                std::unordered_set<int> inter;
                for (int id : result) if (cur.count(id)) inter.insert(id);
                result = inter;
            }
        }
        return std::vector<int>(result.begin(), result.end());
    }

    // OR query — union of all posting lists
    std::vector<int> or_query(const std::vector<std::string>& terms) {
        std::unordered_set<int> result;
        for (const auto& term : terms) {
            auto it = index.find(term);
            if (it == index.end()) continue;
            for (const auto& p : it->second) result.insert(p.doc_id);
        }
        return std::vector<int>(result.begin(), result.end());
    }

    // NOT query — all docs minus docs containing term
    std::vector<int> not_query(const std::string& term) {
        std::unordered_set<int> excluded;
        auto it = index.find(term);
        if (it != index.end())
            for (const auto& p : it->second) excluded.insert(p.doc_id);
        std::vector<int> result;
        for (const auto& [id, _] : docs)
            if (!excluded.count(id)) result.push_back(id);
        return result;
    }

    // Ranked search using TF-IDF sum across query terms
    struct SearchResult {
        int doc_id;
        double score;
        std::string title;
        std::string url;
        std::string snippet;
    };

    std::vector<SearchResult> search(const std::string& query, int top_k = 10) {
        auto terms_raw = tokenize(query);
        std::vector<std::string> terms;
        for (auto& t : terms_raw) if (!t.empty()) terms.push_back(t);

        // candidate docs via OR
        auto candidates = or_query(terms);

        std::vector<SearchResult> results;
        for (int doc_id : candidates) {
            double score = 0.0;
            for (const auto& term : terms) score += tfidf(term, doc_id);
            if (score > 0) {
                std::string snippet = docs[doc_id].content.substr(
                    0, std::min((int)docs[doc_id].content.size(), 150));
                results.push_back({doc_id, score,
                    docs[doc_id].title, docs[doc_id].url, snippet + "..."});
            }
        }

        // sort by score descending
        std::sort(results.begin(), results.end(),
            [](const SearchResult& a, const SearchResult& b){ return a.score > b.score; });

        if ((int)results.size() > top_k) results.resize(top_k);
        return results;
    }

    int doc_count() { return total_docs; }
    int term_count() { return index.size(); }
};
